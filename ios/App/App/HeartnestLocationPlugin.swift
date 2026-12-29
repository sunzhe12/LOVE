import UIKit
import Capacitor
import CoreLocation
import Contacts
import MapKit

final class HeartnestViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(HeartnestLocationPlugin())
    }
}

@objc(HeartnestLocationPlugin)
final class HeartnestLocationPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    let identifier = "HeartnestLocationPlugin"
    let jsName = "HeartnestLocation"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "locate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reverse", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startAuto", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopAuto", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "autoStatus", returnType: CAPPluginReturnPromise)
    ]

    private var manager: CLLocationManager?
    private var locating: CAPPluginCall?
    private var resolving: CAPPluginCall?
    private var cancelGeocoding: (() -> Void)?
    private var waitingForPermission = false
    private var automatic: AutomaticShare?
    private var stoppedVersion: String?

    // Explicit start only. No location grant or bearer token survives a process restart.
    @objc func startAuto(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard UIApplication.shared.applicationState == .active,
                let grant = AutomaticShare(call: call) else {
                return call.reject("请在前台开启自动共享", "unavailable")
            }
            if self.stoppedVersion == grant.version {
                return call.reject("本次授权已撤回", "denied")
            }
            self.automatic?.stop()
            self.automatic = grant
            grant.ended = { [weak self, weak grant] revoked in
                guard let self = self, let grant = grant, self.automatic === grant else { return }
                if revoked { self.stoppedVersion = grant.version }
                self.automatic = nil
            }
            grant.withdrawn = { [weak self] version in
                if self?.stoppedVersion == version { self?.stoppedVersion = nil }
            }
            grant.start()
        }
    }

    @objc func stopAuto(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let current = self.automatic, current.version == call.getString("version") {
                current.stop()
            }
            call.resolve()
        }
    }

    @objc func autoStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let version = call.getString("version", "")
            let running = self.automatic.map { $0.version == version && $0.running } ?? false
            call.resolve(["running": running, "stopped": self.stoppedVersion == version])
        }
    }

    override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(background),
            name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    @objc func locate(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard UIApplication.shared.applicationState == .active else {
                return call.reject("请回到应用前台", "background")
            }
            guard self.locating == nil else {
                return call.reject("正在定位", "busy")
            }
            let manager = CLLocationManager()
            self.manager = manager
            self.locating = call
            manager.delegate = self
            manager.desiredAccuracy = kCLLocationAccuracyBest
            switch manager.authorizationStatus {
            case .authorizedWhenInUse, .authorizedAlways:
                self.requestFix(manager)
            case .notDetermined where call.getBool("interactive", false):
                self.waitingForPermission = true
                manager.requestWhenInUseAuthorization()
            default:
                self.finishFix(error: "denied")
            }
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard manager === self.manager else { return }
        switch manager.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse:
            if waitingForPermission { requestFix(manager) }
        case .notDetermined:
            break
        default:
            finishFix(error: "denied")
        }
    }

    private func requestFix(_ manager: CLLocationManager) {
        waitingForPermission = false
        guard UIApplication.shared.applicationState != .background else {
            return finishFix(error: "background")
        }
        manager.requestLocation()
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self, weak manager] in
            guard let self = self, let manager = manager, self.manager === manager else { return }
            self.finishFix(error: "timeout")
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard manager === self.manager else { return }
        let fix = locations.last { location in
            location.horizontalAccuracy > 0 && abs(location.timestamp.timeIntervalSinceNow) <= 30
                && CLLocationCoordinate2DIsValid(location.coordinate)
        }
        finishFix(fix)
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        guard manager === self.manager else { return }
        finishFix(error: (error as? CLError)?.code == .denied ? "denied" : "unavailable")
    }

    private func finishFix(_ fix: CLLocation? = nil, error: String = "unavailable") {
        guard let call = locating else { return }
        locating = nil
        waitingForPermission = false
        manager?.delegate = nil
        manager?.stopUpdatingLocation()
        manager = nil
        guard let fix = fix, UIApplication.shared.applicationState != .background else {
            return call.reject("无法获取位置", error)
        }
        call.resolve([
            "latitude": fix.coordinate.latitude,
            "longitude": fix.coordinate.longitude,
            "accuracy": fix.horizontalAccuracy,
            "capturedAt": Int64(fix.timestamp.timeIntervalSince1970 * 1000)
        ])
    }

    @objc func reverse(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard UIApplication.shared.applicationState == .active, self.resolving == nil,
                let latitude = call.getDouble("latitude"), let longitude = call.getDouble("longitude"),
                abs(latitude) <= 90, abs(longitude) <= 180 else {
                return call.resolve(["address": ""])
            }
            let fix = CLLocation(latitude: latitude, longitude: longitude)
            self.resolving = call
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self, weak call] in
                guard let self = self, let call = call, self.resolving === call else { return }
                self.finishAddress()
            }
            self.cancelGeocoding = reverseStreet(fix) { [weak self] address in
                guard let self = self, self.resolving === call else { return }
                self.finishAddress(address)
            }
        }
    }

    private func finishAddress(_ address: String = "") {
        guard let call = resolving else { return }
        resolving = nil
        cancelGeocoding?()
        cancelGeocoding = nil
        call.resolve(["address": UIApplication.shared.applicationState == .background ? "" : address])
    }

    @objc private func background() {
        finishFix(error: "background")
        finishAddress()
    }
}

// Foreground check-ins and automatic sharing have separate cancellation handles.
private func reverseStreet(_ fix: CLLocation, completion: @escaping (String) -> Void) -> () -> Void {
    #if compiler(>=6.2)
    if #available(iOS 26.0, macOS 26.0, *) {
        guard let request = MKReverseGeocodingRequest(location: fix) else {
            DispatchQueue.main.async { completion("") }
            return {}
        }
        request.preferredLocale = Locale.current
        request.getMapItems { items, _ in completion(items?.first?.address?.fullAddress ?? "") }
        return { request.cancel() }
    } else {
        return legacyStreet(fix, completion: completion)
    }
    #else
    return legacyStreet(fix, completion: completion)
    #endif
}

@available(iOS, deprecated: 26.0, message: "Use MKReverseGeocodingRequest on newer devices")
@available(macOS, deprecated: 26.0)
private func legacyStreet(_ fix: CLLocation, completion: @escaping (String) -> Void) -> () -> Void {
    let coder = CLGeocoder()
    coder.reverseGeocodeLocation(fix, preferredLocale: Locale.current) { places, _ in
        guard let place = places?.first else { return completion("") }
        if let postal = place.postalAddress {
            let address = CNPostalAddressFormatter.string(from: postal, style: .mailingAddress)
            if !address.isEmpty { return completion(address) }
        }
        let parts = [place.administrativeArea, place.locality, place.subLocality, place.name]
        completion(parts.compactMap { $0 }.joined(separator: " "))
    }
    return { coder.cancelGeocode() }
}

private final class RefuseRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

// A foreground-started, time-limited session. Manager, timers and URL callbacks
// all run on the main queue. No relaunch, location history or partner queries.
private final class AutomaticShare: NSObject, CLLocationManagerDelegate {
    private struct Status: Decodable {
        let version, mode: String
        let legacy, geocoder: Bool
        let serverNow, mineUpdatedAt, activeUntil: Double
        let revision: Int
    }

    let version: String
    var ended: ((Bool) -> Void)?
    var withdrawn: ((String) -> Void)?
    private let base: URLComponents
    private let token: String
    private let useAddress: Bool
    private var expires: Date
    private var deadline: TimeInterval
    private var starting: CAPPluginCall?
    private var finished = false
    private let monitor = CLLocationManager()
    private var precise: CLLocationManager?
    private var pending: Status?
    private var cancelStreet: (() -> Void)?
    private var streetID: UUID?
    private var next: DispatchWorkItem?
    private var limit: DispatchWorkItem?
    private var task: URLSessionDataTask?
    private let session: URLSession

    init?(call: CAPPluginCall) {
        guard let origin = URLComponents(string: call.getString("base", "")),
            origin.scheme == "https", !(origin.host ?? "").isEmpty, origin.user == nil,
            origin.password == nil, origin.query == nil, origin.fragment == nil, origin.path.isEmpty,
            let token = call.getString("token"), token.utf8.count == 43,
            token.range(of: "^[a-zA-Z0-9_-]+$", options: .regularExpression) != nil,
            let version = call.getString("version"), UUID(uuidString: version) != nil,
            let ms = call.getDouble("remainingMs"), ms > 0, ms <= 28_800_000,
            (Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") as? [String])?.contains("location") == true
            else { return nil }
        self.base = origin
        self.token = token
        self.version = version
        useAddress = call.getBool("address", false)
        expires = Date(timeIntervalSinceNow: ms / 1000)
        deadline = ProcessInfo.processInfo.systemUptime + ms / 1000
        starting = call
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.timeoutIntervalForRequest = 7
        config.timeoutIntervalForResource = 10
        session = URLSession(configuration: config, delegate: RefuseRedirects(), delegateQueue: .main)
        super.init()
    }

    deinit {
        if !finished {
            monitor.stopUpdatingLocation()
            precise?.stopUpdatingLocation()
            cancelStreet?()
            session.invalidateAndCancel()
        }
    }

    private var authorized: Bool {
        switch monitor.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways: return true
        default: return false
        }
    }

    private var valid: Bool {
        if finished { return false }
        if expires.timeIntervalSinceNow <= 0 || ProcessInfo.processInfo.systemUptime >= deadline {
            stop()
            return false
        }
        if !authorized {
            stop(revoked: true)
            return false
        }
        return true
    }

    var running: Bool { valid && starting == nil }

    func start() {
        guard valid else { return }
        expire(after: expires.timeIntervalSinceNow)
        checkStatus()
    }

    private func expire(after seconds: TimeInterval) {
        limit?.cancel()
        deadline = min(deadline, ProcessInfo.processInfo.systemUptime + seconds)
        expires = min(expires, Date(timeIntervalSinceNow: seconds))
        let expiry = DispatchWorkItem { [weak self] in self?.stop() }
        limit = expiry
        DispatchQueue.main.asyncAfter(wallDeadline: .now() + seconds, execute: expiry)
    }

    func stop(revoked: Bool = false) {
        guard !finished else { return }
        finished = true
        limit?.cancel()
        next?.cancel()
        task?.cancel()
        cancelStreet?()
        cancelStreet = nil
        monitor.delegate = nil
        monitor.stopUpdatingLocation()
        monitor.allowsBackgroundLocationUpdates = false
        clearFix()
        if revoked {
            // Only stop this exact grant. The bridge can retry on reconnect.
            send(body: ["action": "stop", "version": version]) { [withdrawn, version] code, _ in
                if code == 200 || code == 409 { withdrawn?(version) }
            }
            session.finishTasksAndInvalidate()
        } else {
            session.invalidateAndCancel()
        }
        starting?.reject("自动共享未能启动", revoked ? "denied" : "unavailable")
        starting = nil
        ended?(revoked)
    }

    private func schedule(_ delay: TimeInterval, _ action: @escaping (AutomaticShare) -> Void) {
        next?.cancel()
        let item = DispatchWorkItem { [weak self] in
            guard let self = self, self.valid else { return }
            action(self)
        }
        next = item
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: item)
    }

    private func send(address: Bool = false, body: [String: Any]? = nil,
        completion: @escaping (Int, Data) -> Void) {
        var endpoint = base
        endpoint.path = address ? "/api/address" : "/api/location"
        if !address { endpoint.query = "status=1" }
        guard let url = endpoint.url else { return completion(0, Data()) }
        var request = URLRequest(url: url)
        request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        request.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        if let body = body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        }
        task = session.dataTask(with: request) { [weak self] data, response, error in
            if self?.finished == false { self?.task = nil }
            guard error == nil, let http = response as? HTTPURLResponse,
                let data = data, data.count <= 16384 else { return completion(0, Data()) }
            completion(http.statusCode, data)
        }
        task?.resume()
    }

    // Check consent before requesting a precise fix. The server also checks the
    // version and revision on POST, so a manual refresh wins over an older fix.
    private func checkStatus() {
        guard valid else { return }
        send { [weak self] code, data in self?.receive(code, data) }
    }

    private func receive(_ code: Int, _ data: Data) {
        guard valid else { return }
        if code == 409 { return schedule(2) { $0.checkStatus() } }
        if code == 0 || code >= 500 || code == 429 {
            if starting != nil { return stop() }
            return schedule(60) { $0.checkStatus() }
        }
        guard code == 200, let status = try? JSONDecoder().decode(Status.self, from: data),
            status.version == version, !status.legacy, status.mode == "auto",
            status.activeUntil > status.serverNow, status.revision > 0 else { return stop() }
        let remaining = (status.activeUntil - status.serverNow) / 1000
        if remaining < expires.timeIntervalSinceNow { expire(after: remaining) }
        if let call = starting {
            guard UIApplication.shared.applicationState == .active else { return stop() }
            monitor.delegate = self
            monitor.showsBackgroundLocationIndicator = true
            monitor.allowsBackgroundLocationUpdates = true
            monitor.pausesLocationUpdatesAutomatically = false
            monitor.desiredAccuracy = kCLLocationAccuracyHundredMeters
            monitor.distanceFilter = 50
            monitor.startUpdatingLocation()
            starting = nil
            call.resolve()
        }
        let delay = max(0, 120 - (status.serverNow - status.mineUpdatedAt) / 1000)
        if delay > 0 { return schedule(delay) { $0.checkStatus() } }
        // Reuse a recent accurate event, or ask once for a fresh reading even
        // if the phone is stationary. Do not run high-accuracy GPS continuously.
        if let fix = monitor.location, usable(fix), fix.horizontalAccuracy <= 100 {
            return resolve(fix, status)
        }
        let manager = CLLocationManager()
        precise = manager
        pending = status
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        manager.requestLocation()
        schedule(15) { $0.missedFix() }
    }

    private func clearFix() {
        precise?.delegate = nil
        precise?.stopUpdatingLocation()
        precise = nil
        pending = nil
    }

    private func missedFix() {
        clearFix()
        schedule(60) { $0.checkStatus() }
    }

    private func usable(_ fix: CLLocation) -> Bool {
        (0...100_000).contains(fix.horizontalAccuracy) &&
            CLLocationCoordinate2DIsValid(fix.coordinate) && abs(fix.timestamp.timeIntervalSinceNow) < 30
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if !authorized { stop(revoked: true) }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        guard valid else { return }
        if (error as? CLError)?.code == .denied { return stop(revoked: true) }
        if manager === precise { missedFix() }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard valid, let status = pending, let fix = locations.last(where: usable) else { return }
        if manager === monitor && fix.horizontalAccuracy > 100 { return }
        clearFix()
        next?.cancel()
        resolve(fix, status)
    }

    private func resolve(_ fix: CLLocation, _ status: Status) {
        guard valid else { return }
        if fix.horizontalAccuracy > 100 { return publish(fix, status, "") }
        let id = UUID()
        streetID = id
        cancelStreet = reverseStreet(fix) { [weak self] address in
            if self?.streetID == id { self?.streetResolved(fix, status, address) }
        }
        schedule(5) { $0.streetResolved(fix, status, "") }
    }

    private func streetResolved(_ fix: CLLocation, _ status: Status, _ name: String) {
        guard valid, let cancel = cancelStreet else { return }
        streetID = nil
        cancelStreet = nil
        next?.cancel()
        cancel()
        guard name.isEmpty && useAddress && status.geocoder else { return publish(fix, status, name) }
        send(address: true, body: coordinates(fix)) { [weak self] code, data in
            guard let self = self, self.valid else { return }
            if code == 401 || code == 403 || code == 409 { return self.stop() }
            let remote = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            self.publish(fix, status, code == 200 ? (remote?["address"] as? String ?? "") : "")
        }
    }

    private func coordinates(_ fix: CLLocation) -> [String: Any] {
        ["version": version, "latitude": fix.coordinate.latitude, "longitude": fix.coordinate.longitude]
    }

    private func publish(_ fix: CLLocation, _ status: Status, _ name: String) {
        guard valid else { return }
        guard usable(fix) else { return missedFix() }
        let street = name.replacingOccurrences(of: "[\\p{Cc}\\s]+", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        var body = coordinates(fix)
        body["action"] = "auto"
        body["revision"] = status.revision
        body["accuracy"] = fix.horizontalAccuracy
        body["address"] = String(decoding: street.utf16.prefix(300), as: UTF16.self)
        send(body: body) { [weak self] code, data in self?.receive(code, data) }
    }
}
