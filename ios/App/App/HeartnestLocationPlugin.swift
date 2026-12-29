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
        CAPPluginMethod(name: "reverse", returnType: CAPPluginReturnPromise)
    ]

    private var manager: CLLocationManager?
    private var locating: CAPPluginCall?
    private var resolving: CAPPluginCall?
    private var cancelGeocoding: (() -> Void)?
    private var waitingForPermission = false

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
            #if compiler(>=6.2)
            if #available(iOS 26.0, macOS 26.0, *) {
                guard let request = MKReverseGeocodingRequest(location: fix) else {
                    return self.finishAddress()
                }
                self.cancelGeocoding = { request.cancel() }
                request.preferredLocale = Locale.current
                request.getMapItems { [weak self] items, _ in
                    guard let self = self, self.resolving === call else { return }
                    self.finishAddress(items?.first?.address?.fullAddress ?? "")
                }
            } else {
                self.reverseLegacy(fix, call: call)
            }
            #else
            self.reverseLegacy(fix, call: call)
            #endif
        }
    }

    @available(iOS, deprecated: 26.0, message: "Use MKReverseGeocodingRequest on newer devices")
    @available(macOS, deprecated: 26.0)
    private func reverseLegacy(_ fix: CLLocation, call: CAPPluginCall) {
        let coder = CLGeocoder()
        self.cancelGeocoding = { coder.cancelGeocode() }
        coder.reverseGeocodeLocation(fix, preferredLocale: Locale.current) { [weak self] places, _ in
            guard let self = self, self.resolving === call else { return }
            guard let place = places?.first else { return self.finishAddress() }
            if let postal = place.postalAddress {
                let address = CNPostalAddressFormatter.string(from: postal, style: .mailingAddress)
                if !address.isEmpty { return self.finishAddress(address) }
            }
            let parts = [place.administrativeArea, place.locality, place.subLocality, place.name]
            self.finishAddress(parts.compactMap { $0 }.joined(separator: " "))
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
