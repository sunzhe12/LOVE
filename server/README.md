# 恋屿 · 双人同步服务

单个 Node.js 进程即可提供配对、文字聊天、心情、纪念日、清单、照片同步和可选的在线写作。双人空间还会同步照片回应、物品墙的纪念物选择、各自的头像、主页封面、角色装扮、作息和自愿开启的周期提醒。配对后还可以限时共享位置。默认只监听本机，适合个人自托管和开发验证。

## 启动和验证

在应用根目录使用官方 Node.js 24 或更新版本。后端只使用 Node.js 内置模块。首次启动会创建 `server/data/heartnest.sqlite`。开发时直接执行 `npm run dev` 即可同时启动前后端。独立运行有以下命令。

```sh
# 只启动同步接口，读取已有的 server/.env
node server/index.mjs

# 需要同时由 Node 托管网页时，先生成 dist/
npm run build
npm run server

# 在临时回环端口和独立数据库上测试。模型响应由测试程序在本地模拟。
node --test server/*.test.mjs
```

运行后访问 [服务状态](http://127.0.0.1:8787/api/status)。没有写作配置时，返回 `{"ok":true,"ai":false}`。若已构建网页，可以用两个互不共享浏览器存储的会话访问 [网页](http://127.0.0.1:8787/)，分别创建、加入同一空间，然后测试两边发送和删除消息。

**两台真机需要连接同一个后端。** 手机上的 `127.0.0.1` 指手机自己。建议把此服务放在可信的私有网络内，用反向代理提供 HTTPS、保留 Host，并允许不少于 3 MiB 的请求体。勿将 Vite 开发服务器作为公网服务。跨域的网页需要设置 `ALLOWED_ORIGINS`。原生安装包的 API 地址应指向此服务的 HTTPS 地址。

### 可选配置

首次设置时把 `.env.example` 复制为同目录的 `.env`，不要覆盖已有配置。进程环境变量优先。修改后重启服务。以下设置只属于服务器，密钥不要写入以 `VITE_` 开头的变量、前端构建目录或安装包。

| 变量 | 默认值 | 用法 |
| --- | --- | --- |
| `HOST` / `PORT` | `127.0.0.1` / `8787` | 监听地址和端口。开发代理默认连接 8787，如需改变端口，在启动 npm 的环境中传入同一 PORT。 |
| `DB_PATH` | `data/heartnest.sqlite` | 相对路径以 server 目录为基准，支持绝对路径。不要放入 public 或 dist。 |
| `ROOM_MIB` / `MAX_ROOMS` | 256 / 20 | 每个空间已序列化 data 的容量上限和可并存空间数。数据库还会占用索引和空闲页空间。 |
| `ALLOWED_ORIGINS` | 留空 | 额外允许的来源，含协议和可选端口，以逗号分隔，不加末尾斜杠。允许同源、HTTP(S) 回环地址和 `capacitor://localhost`。 |
| `TENCENT_MAP_KEY` | 留空 | 腾讯位置服务 WebService API 密钥。填写后提供可选街道地址解析。仅配对成员可调用，用法见[位置共享说明](../docs/位置共享.md)。 |
| `AI_BASE_URL` | 留空 | 兼容 Chat Completions 的 HTTPS 基地址，例如 `https://api.openai.com/v1`。仅本机回环模型可用 HTTP。服务会追加 `/chat/completions`。 |
| `AI_MODEL` / `AI_API_KEY` | 留空 | 提供商支持的模型标识和对应密钥。三项配置都存在才启用在线写作。 |
| `AI_DAILY_LIMIT` | 30 | 全服务按 UTC 日统计的写作请求上限。请求发出即计数，失败也占一次。 |

写作请求仅在调用 `/api/ai` 时发给所选服务商。上游收到固定任务指令和本次提交的纯文字，没有数据库读取接口。服务端不保存提示词或回复，限额表只记录日期、次数。用户粘贴到输入框中的文字会发送给服务商，是否留存还取决于服务商政策。调用超时为 25 秒，不自动重试。上游需支持非流式 `choices[0].message.content` 文本和输出长度参数，OpenAI 官方地址使用 `max_completion_tokens`，其他地址使用 `max_tokens`。

## HTTP 契约

请求与响应均为 JSON。POST 需带 `Content-Type: application/json`，标记“需”的接口还要带 `Authorization: Bearer <token>`。时间为 Unix 毫秒。错误返回 `{code,error}`，其中 `error` 是面向用户的中文提示。

| 接口 | 登录 | 请求 | 成功响应 |
| --- | --- | --- | --- |
| GET /api/status | 否 | 无 | `{ok:true,ai:boolean}`，仅表示是否配置，不会调用上游 |
| POST /api/create | 否 | `{name}` | `{token,roomId,memberId,invite,expiresAt}` |
| POST /api/join | 否 | `{name,invite}` | `{token,roomId,memberId}` |
| POST /api/invite | 需 | `{}` | `{invite,expiresAt}`，重新生成会立即作废旧码 |
| POST /api/profile | 需 | `{name,gender?}` | `{id,name,gender}`，只改本人资料，昵称最长 32 |
| GET /api/sync?after=0 | 需 | after 为非负整数，默认 0 | `{members:[{id,name,gender?}],records,cursor,hasMore,routines:true,personalization:true,memoryWall:true,decor:true,windowViews:true,photoPlaces:boolean}`，仅本人条目含 gender |
| GET /api/sync?after=0&location=status | 需 | 请求共享状态 | 已配对时附加 `location` 元数据，不包含临时共享坐标，不改变记录游标 |
| GET /api/location | 需 | 已配对 | 双方的最新有效位置及共享状态，附加 `?status=1` 仅返回状态 |
| GET /api/sync?after=0&location=1 | 需 | 兼容 V0.2.6 客户端 | 已配对时附加完整位置快照 |
| POST /api/address | 需 | 已配对，`{latitude,longitude,version}` | `{address}`，查找失败返回空字符串 |
| POST /api/location | 需 | 已配对，操作为 `start`、`mode`、`update`、`auto` 或 `stop` | 本人操作完成后的最新位置快照，附加 `?status=1` 仅返回状态 |
| POST /api/record | 需 | `{id,kind,data}` 或 `{id,kind,deleted:true}`，可选条件见下文 | 一条包含服务端版本信息的记录 |
| POST /api/ai | 需 | `{task,text}`，task 取 summary、post、caption、plan 之一，文字最长 4,000 | `{text}` |
| POST /api/leave | 需 | `{}` | `{ok:true}`，解散空间并删除服务端双方成员和记录 |

`record` 和 `sync` 返回的记录均为 `{id,kind,data,memberId,updatedAt,deleted,seq}`。服务端根据令牌决定当前空间和编辑者，忽略客户端时钟的排序影响。id 为 1 至 96 位字母、数字、下划线或短横线，建议应用端随机生成 UUID。空间的在一起日期使用固定 id `couple`。data 仅可含下表字段，以及可选的 `createdAt` 毫秒整数。长度按 JavaScript 字符串长度计算。

| kind | data | 谁可以编辑或删除 |
| --- | --- | --- |
| message | `{text}`，1 至 1500 | 原作者 |
| mood | `{mood,text}`，mood 1 至 16，text 可空 | 原作者 |
| photo | `{image,text,date,action,label,souvenir?,place?}`，text 和 label 可为空字符串，label 最长 100 | 原作者 |
| wish | `{text,date,done}`，date 可为空字符串，done 为布尔值 | 原作者，包括勾选完成 |
| date | `{text,date,yearly}`，yearly 为布尔值 | 原作者 |
| couple | `{date}` | 双方 |
| echo | `{photoId,companionId,gift,text}`，text 最长 160，可空。没有附图时传 `companionId: ""` | 回应作者 |
| windowView | `{image,city,text,localTime,sky}`，每人最新一幅，须提交 ifSeq | 仅本人写入和撤回，双方可见 |
| decor | `{item,color}`，每人固定一个摆件位。须提交 ifSeq | 仅本人写入，双方可见 |
| routine | `{weekday,weekend}`，两个各含五个活动的数组。须提交 ifSeq | 仅该成员写入，双方可见 |
| avatar | `{image,style}`，JPEG 或空字符串，内置样式编号 0、2 或 4 | 本人 |
| cover | `{image}`，JPEG | 本人 |
| look | `{hair,outfit}`，发色 brown、black、honey，衣服 rose、mint、sky、lilac、orange | 本人 |
| cycleStatus | `{day,phase}`，摘要日期和阶段 period、follicular、luteal 或 unknown | 仅本人可写，开启和更新须在资料中选择女性 |

聊天发送后如果响应丢失，原样重试应复用同一条消息的 `id` 和完整 `data`，包括首次生成的 `createdAt`。服务端对同一作者、同一编号、相同内容的消息返回原记录，保留 `seq` 和 `updatedAt`。删除后重试不会恢复原消息。聊天页按服务端记录顺序显示，避免两部手机的时钟偏差打乱对话。

除消息和回应外 text 最长 500。日期使用存在的 `YYYY-MM-DD`。照片以 JPEG、PNG 或 WebP 的 Base64 Data URL 内嵌。接口检查类型、编码和文件头，不会重新解码图像。动作支持 `hug`、`dance`、`picnic`、`walk`、`photo`、`rest`。礼物支持 `tea`、`flower`、`star`。单条请求最大 3 MiB，含 Base64 膨胀和 JSON。

### V0.2.10 同一扇窗

- 同步返回 `windowViews: true`。沿用 records 表和增量游标。每人一条固定 `windowView_<memberId>`，按空间成员顺序显示。创建和撤回后重新发布传 `ifSeq: 0`，更新或删除须匹配当前记录的 seq。用户只能写自己的窗格。
- `image` 为不超过 1.8 MiB 的 JPEG 数据 URL 或空字符串，空值使用程序绘制的天空。城市 city 和留言 text 可空，分别最多 24 和 80 个 UTF-16 代码单元。localTime 形如 `2027-01-01T18:01`，是发布手机当时的本地时间。sky 为 sun、cloud、rain、snow、sunset、moon 之一。
- 窗景和照片、共享位置分开，不参与写作上下文。客户端直接处理可选的 [Open-Meteo 天气查询](../docs/同一扇窗.md)，无需给服务端配置密钥。服务器只收到确认分享的内容，不接收城市中心坐标。

### V0.2.7 照片地点与双人布置

- `photoPlaces: true` 表示支持在照片记录里附加可选的 `place: {latitude,longitude,name,accuracy?}`。经纬度为 WGS84 十进制度，精度可省略，范围为 0 到 100,000 米。地名 1 至 80 个字符。由作者选择和保存，配对双方均可查看，局域网演示模式禁用。不会从临时位置共享自动生成。移除地点时按照片当前版本提交完整数据，省略 `place`。已备份的数据库仍可能含有移除前的地点。
- `decor: true` 支持每人一个摆件，`item` 可选 `bunny`、`cactus`、`star`、`balloons` 或 `none`，`color` 可选 `peach`、`mint`、`lemon` 或 `lilac`。服务端只收选项，不收模型、脚本或空间坐标。心情表情由当日最新的本人心情记录派生，不新增行为跟踪。
- 以上两项沿用原表结构。两台设备请一起升级。详情参见[小屋与足迹](../docs/小屋与足迹.md)。

### V0.2.8 限时共享位置

双方分别决定是否开启、共享多久和使用哪种模式。手动模式保留最后一次成功上传的位置。开启自动模式后，本人的客户端尝试每两分钟更新一次，仍可主动刷新。另一方可以只查看，不能唤起对方设备或修改其模式。断网、定位失败或系统暂停应用时，地图上的点可能已经过时，请核对更新时间。

- 普通 `sync` 默认不返回临时共享信息。`sync?location=status` 附加状态，`GET /api/location?status=1` 可单独读取状态，均不返回临时共享坐标、精度和地址。`GET /api/location` 返回完整快照。旧客户端的 `sync?location=1` 仍可请求完整快照。请同时升级两端与服务。
- 状态字段为 `{serverNow,serial,version,revision,mode,legacy,mineUpdatedAt,activeUntil,mineRef,otherRef,otherExpiresAt,geocoder}`。时间均为 Unix 毫秒。`mode` 是本人的 `manual` 或 `auto`，未开启时为 `manual`。`legacy` 仅在本人仍有旧版授权时为真。`mineUpdatedAt` 是本人最新点位的接收时间，无有效位置时为 0。`activeUntil` 是本人授权的截止时间，关闭时为 0。`geocoder` 表示服务器是否已配置地址解析。
- `mineRef`、`otherRef` 是每次成功发布时生成的随机点位标识，失效时为 `null`。若状态通知先于地图请求返回，只有标识仍一致的点位才可显示。`otherExpiresAt` 是对方最新点位的截止时间，无有效位置时为 0。用户另行保存在照片上的地点按照片记录同步。
- 客户端先比较 `serverNow`，同毫秒再按服务进程内递增的 `serial` 接受更新的快照。每人仅能读取自己的授权版本 `version` 和操作序号 `revision`。序号开启时为 1，每次成功切换模式或更新位置加 1，停止或到期归零。拒绝旧序号可避免迟到的更新覆盖新操作。
- 完整快照额外包含 `mine` 和 `other`，分别为本人及伴侣的最新有效位置。未开启、暂时没有新定位或已过期时为 `null`。有效位置由 `{latitude,longitude,accuracy,address,updatedAt,expiresAt}` 组成。坐标使用十进制度，纬度在 ±90°、经度在 ±180° 内。精度为 0 到 100,000 之间的米数。地址最长 300 个字符，不含控制字符，无法解析时传空串。
- 位置请求体上限 4 KiB。服务端使用令牌确定身份，不接受客户端指定成员、空间、其他成员的操作版本或时间。

| 操作 | POST /api/location 请求体 | 行为 |
| --- | --- | --- |
| 开始 | `{action:"start",version,duration,mode,latitude,longitude,accuracy,address}` | 使用当前本人版本，时长可选 15、60 或 480 分钟。成功后更换版本 |
| 切换模式 | `{action:"mode",version,revision,mode}` | 仅切换本人的有效授权，保持版本、最后点位、更新时间和截止时间 |
| 主动刷新 | `{action:"update",version,revision,latitude,longitude,accuracy,address}` | 两种模式均可刷新，不改变模式或延长时限 |
| 自动更新 | `{action:"auto",version,revision,latitude,longitude,accuracy,address}` | 仅接受有效自动授权的更新，同样检查版本、序号和时限。客户端负责两分钟的更新间隔 |
| 停止 | `{action:"stop",version?}` | 立即清除本人点位并更换版本。可选版本必须匹配，避免旧通知误停新授权。省略版本时也会让未到达的开启请求失效 |

服务端以收到位置时的时间为 `updatedAt`。两种模式都将 `expiresAt` 设为授权截止时间。旧版客户端发起共享时省略 `mode`，该次授权仍仅保留每个点位最多三分钟。旧版授权需要停止并重新开启才能切换模式。

客户端断网也要按截止时间隐藏旧点位。断网时本机停止上传，服务器收到停止请求后才会撤回已共享的位置。若未送达，对方仍可能看到最后位置直至授权到期。自动更新与撤回可用 `POST /api/location?status=1`，避免读取另一方的坐标。未配对写入返回 `403 NOT_PAIRED`，授权结束、版本失效、操作序号过时或自动更新时模式不符返回 `409 CONFLICT`。客户端应重新同步，不能拿新版本自动重开。

临时共享位置仅由同一个服务进程在内存中保留最新点位，定时清除，读取时也检查过期。临时点位不会进入 `records`、SQLite 或数据库备份。解散空间、进程退出或重启均会移除共享状态。两台手机须使用同一服务进程。使用 HTTPS，并关闭代理、监控工具对敏感请求体及响应的记录。收到位置的人可能已复制或截图，停止共享无法收回这些副本。

**街道地图**　显示双人地图时，客户端向所选的 OpenStreetMap 或 [OpenFreeMap](https://openfreemap.org/) 请求图块。图块请求会透露所浏览区域和网络地址。两种底图均无需在服务端配置密钥。地图无需腾讯地址解析，拖动和缩放不会触发设备定位。

**可选地址服务**　临时共享时，应用只在本人另行勾选、定位精度在 100 米内且系统未返回地址时调用 `POST /api/address`。照片打卡可由用户单独请求地名，调用同一接口，无需开启位置共享。请求体最多 1 KiB，每位成员每分钟最多 12 次。开始共享前也可为本次定位解析街道。必须提供本人最新共享版本。无地图配置返回 `503 NO_GEOCODER`，过时版本返回 `409 CONFLICT`。服务只将经纬度和必要的接口参数发给腾讯位置服务，按 GPS 坐标查询，不转发登录凭据或双人身份。禁止记录出站完整 URL，其中含密钥与坐标。地图方的数据处理规则由其自行制定。局域网试用服务禁用位置快照、发布与地址查询。

### 个人资料和周期提醒

- 请先备份旧库，再更新并重启服务。启动时自动为成员表增补 `gender` 列。旧账号和新账号都默认为 `unspecified`，也可选 `female` 或 `male`。旧客户端只改昵称时保留原设置。同步响应中的 `personalization: true` 表示支持这批接口。旧库中已有心愿和纪念日由当前记录上的 `memberId` 对应成员维护，历史版本未另存首发者。
- `avatar`、`cover`、`look`、`cycleStatus`、`decor` 与 `routine` 分别使用固定标识 `<kind>_<本人 memberId>`。每次写入、删除都要传 `ifSeq`，首次或删除后重建为 0，其余用当前有效记录的版本。不能指定编辑者。除封面外，配对双方均可读取这些记录。同步查询仅向所有者返回其封面，包含删除标记在内。
- 周期默认关闭。选择女性不会自动创建提醒。自行开启后，客户端提交当前日期和阶段，服务端按本人固定标识覆盖旧摘要。记录不接收经期起止日期、经量、备注或历史列表。摘要日期用来判断提醒是否过期，阶段由客户端计算，服务端不作医学推断。仅凭可见的阶段和日期，接收者也可能推测到敏感信息。
- 关闭时删除本人的 `cycleStatus`。为避免后台阶段刷新造成撤回失败，删除此项时允许携带较旧的正版本号。另一端下次同步会收到空数据删除标记。改为男性或未设置时，服务会在同一事务内撤回本人的提醒。服务不会清除对方已保存的副本或历史备份。性别资料、图片和阶段摘要均以明文存储于服务器，请使用可信的服务和 HTTPS。

### V0.2.5 照片与物品墙

**为照片选纪念物。** 同步响应中的 `memoryWall: true` 表示服务支持手动选择。照片作者可以在 `photo.data` 里加上 `"souvenir": "shell"`，两人就能从物品墙上的贝壳找到这张照片。纪念物直接使用照片的标识，无需再上传图片或写入物品记录。支持 `shell`、`bag`、`cake`、`case`、`heart`、`camera`、`vinyl`、`moon`、`paw`、`flower`。

省略 `souvenir` 时客户端自动匹配纪念物，旧照片也沿用此规则。连接未返回 `memoryWall: true` 的旧服务时请省略该字段。改选时提交完整照片数据及当前 `ifSeq`，恢复自动时从完整数据中去掉 `souvenir`。传空串、`null` 或 `"auto"` 均会返回 400。旧客户端重写照片时如果省略该字段，也会恢复自动匹配。

**旧库兼容。** 服务端不再接受 `habit`、`pin` 或 `expectedPins`。升级时保留旧记录，查询在分页前过滤这两类记录和它们的删除标记，客户端须自行忽略旧缓存。物品墙只依赖现有相册，保留原有照片、回应、礼物和附图。

**回应一张照片。** 先等两张照片都写入成功，再提交下面的示例。将 `photoId` 换成伴侣上传的照片标识，`companionId` 换成自己上传的照片标识，或留空字符串。回应使用新的随机标识。每张照片同时只能有一条回应。作者可以修改礼物、附图和文字，不能更换目标照片。撤回时按原有删除接口提交，重新回应需使用新标识。

```json
{
  "id": "55faf7e4-6808-45ee-9124-f317ab6cb85b",
  "kind": "echo",
  "data": {
    "photoId": "partner_walk",
    "companionId": "my_window",
    "gift": "tea",
    "text": "你在散步，我刚好泡了茶。"
  }
}
```

**安排独立日常**　V0.2.3 的每人作息使用固定标识 `routine_<本人 memberId>`。周一至周五和周末各存五个时段，按 06–10、10–14、14–18、18–22、22–06 排列。可选 `auto`、`work`、`read`、`tea`、`music`、`nap`。写入和删除都要传 `ifSeq`，第一次或删除后重设传 0，其余传上次有效版本。恢复全部默认时删除这条记录。不能代对方设置或清除。建议、试演、镜头和猫咪位置不进入该记录。同步响应包含 `routines: true`，缺少该字段的旧服务只支持临时试演。更新程序后重启服务即可使用，无新表。

**删除照片。** 服务端在一次事务中删除指向该图的回应和旧版摆放引用。其他回应若使用该图作为附图，仅清空 `companionId`，保留作者、原文、礼物及创建时间。每条变更独立计入游标和容量，原图最后写入删除标记。`POST /api/record` 仍只返回原图的删除标记，两端须从各自上次同步的游标拉取全部变化。

**失败与升级。** 格式错误返回 400，越权返回 403。引用其他空间、已删除或不存在的照片统一返回 404。重复回应、换目标或标识冲突返回 409，刷新后根据最新记录操作。升级时保留原数据库，启动时自动补充两个照片引用索引。新版禁止其他类型新建占用固定标识的记录。如旧版自定义标识恰好重名，旧记录仍能同步、编辑和删除。为避免覆盖旧内容，该标识仍属于原类型。

### 重试和版本检测

`POST /api/record` 支持以下两个顶层字段，与 `id`、`kind` 同级。它们只约束本次写入，不存入记录。

| 字段 | 适用范围 | 写入规则 |
| --- | --- | --- |
| `createOnly: true` | 仅 photo 首次上传及重试 | 同一空间、同一作者、同一 id 且 data 完全一致时返回原记录，不增加 seq、字节数或条数。不与 ifSeq 同传。 |
| `ifSeq` | 所有类型的写入或删除 | 仅当该条记录的当前版本等于预期值时提交，撤回本人阶段分享的例外见上文。使用该记录的 seq，缺失或已删除记 0。原有标识复用规则仍生效。 |

**上传断线后重试。** 从首次请求起即带 `createOnly: true`，保留原始 id、图片编码、文字、标签、动作、纪念物选择、日期和 `createdAt`。JSON 字段顺序可变。若已被本人修改且内容不同，或照片被删除，返回 409。尝试写入伴侣的照片返回 403。上传重试依然计入请求限流。编辑已上传的照片时去掉 `createOnly`，使用 `ifSeq`。

版本必须是非负安全整数。必需字段缺失、格式或组合错误返回 400。版本冲突返回 409 CONFLICT。遇到冲突请先同步，检查最新记录后再继续。

### 增量同步与冲突

1. 每个空间的游标单独保存。首次从 0 开始，收到响应后，按 id 更新记录。若 deleted 为真，删除对应本地记录。每页最多 100 条，data 合计最多 4 MiB。
2. 只在本页全部落盘后保存返回的 cursor。如果 hasMore 为真，继续请求下一页。**写入接口返回的 seq 不能直接当成同步游标**，否则可能漏掉对方稍早的操作。
3. 同一条记录只保留最新版本。未提交版本条件时，双方同时修改在一起日期以服务端最后一次成功提交为准。成员列表每次同步都返回。删除后保留空数据的记录标记，只有 couple 和上文五种成员固定标识可以按原类型复用。每个空间最多 50,000 个 id，含已删除记录。
4. 常见问题包括 400 INVALID_INVITE、401 UNAUTHORIZED、403 FORBIDDEN、409 PAIRED 或 CONFLICT、413 QUOTA 或 TOO_LARGE、429 RATE_LIMIT 或 AI_QUOTA、502 AI_UNAVAILABLE、503 AI_DISABLED。401 时应停止轮询并清除失效凭据，避免把旧空间内容自动提交到新空间。

## 使用边界

- 16 位随机邀请码的有效期为 24 小时，只能使用一次。请私下交给伴侣。对方成功加入后能看到空间已有的全部共享内容，个人封面和性别仅本人可见。成员令牌为 32 个随机字节，服务端只保存令牌和邀请码的摘要。令牌长期有效，解散后双方失效。无账号找回、多设备登录或设备级撤销功能。
- **任意一方解散会删除整个服务端空间。** 对方设备的离线副本、备份或此前已复制的内容，服务端无法远程抹除。数据库含明文共享内容，未做端到端加密。请保护宿主机、数据库、日志和备份。
- 默认允许访问者创建空间，持有效成员令牌即可请求写作，包括尚未配对的创建者。不要把此配置直接用作开放注册的公网服务。个人部署建议使用私有网络或外层访问控制，并设置模型服务商费用上限。
- 进程每分钟按直接连接 IP 限制 API 总量 600 次、创建 12 次、加入 20 次。每成员每分钟可写 150 条记录、请求 5 次写作、开启位置共享与切换模式及更新位置合计 30 次、调用其他每个写接口 12 次。停止位置共享只受 IP 总量限制。反向代理会让用户共享连接 IP，公网部署需要单独设计可信代理与网关限流。
- 写入采用单进程 SQLite 事务，图片随同步页传输。面向更大规模使用，需要独立对象存储、图像解码和像素上限检查、可恢复账号、备份恢复演练以及独立安全评估。

## 方案调研与代码来源

| 来源 | 许可证或用途 | 选型 |
| --- | --- | --- |
| [Node.js](https://github.com/nodejs/node/blob/main/LICENSE) 与 [node:sqlite](https://nodejs.org/api/sqlite.html) | Node 自身采用 MIT，随附组件另列条款 | 实际调用内置 HTTP、随机数、SQLite、fetch 等接口，后端无需新增 npm 包。 |
| [SQLite](https://www.sqlite.org/copyright.html) | 公有领域 | 使用随 Node 提供的 SQLite，事务消费邀请码，唯一约束限制每个空间两个成员。 |
| [PocketBase](https://github.com/pocketbase/pocketbase) | MIT | 比较了嵌入式 SQLite 与文件管理能力；此版使用已有 Node 运行环境，省去第二个服务。 |
| [Supabase](https://github.com/supabase/supabase) | 主仓库 Apache-2.0，各组件另有条款 | 评估了认证、对象存储和实时订阅，多用户生产版可进一步评估这些功能。 |
| [Actual](https://github.com/actualbudget/actual) | MIT | 参考本地优先与设备同步的使用方式。此处自行实现按版本增量拉取，不包含其同步算法。 |
| [OpenAI Node SDK](https://github.com/openai/openai-node) 与 [Chat Completions 接口](https://platform.openai.com/docs/api-reference/chat/create) | SDK 为 Apache-2.0 | 对照请求和响应格式，实际以 fetch 连接兼容服务。 |
| [OWASP REST Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html) | 接口防护参考 | 对每个私有接口鉴权、限制请求大小、验证字段和限制跨域来源。 |

比较项目没有被复制或打包进本服务。

## V0.2.1 备份、恢复与旧库升级演练

在项目根目录使用 Node.js 24 或更新版本。所有路径显式传入，相对路径按当前工作目录解析。脚本不会加载服务配置、切换数据库或重启服务。下面假设已有可信的演练库 `demo/old.sqlite`，且 `demo` 目录支持硬链接。

```sh
node server/snapshot.mjs verify demo/old.sqlite
node server/snapshot.mjs backup demo/old.sqlite demo/backup.sqlite
node server/snapshot.mjs restore demo/backup.sqlite demo/restored.sqlite
node server/snapshot.mjs upgrade demo/restored.sqlite demo/upgraded.sqlite
node server/snapshot.mjs verify demo/upgraded.sqlite
node --test server/snapshot.test.mjs
```

- `verify <source>` 只读检查 SQLite 完整性、外键、必需字段、记录 JSON、字节数、条数和游标，输出空间数、成员数和记录数（含删除标记）。不能替代双端功能验证。
- `backup <source> <destination>` 和 `restore <source> <destination>` 都通过 SQLite 备份接口从只读源生成新副本。恢复时把备份当作源，保留备份和当前库，以便核对后再决定切换。
- `upgrade <source> <destination>` 在新副本上执行当前版本的建表与索引初始化，再次校验。支持此项目 V0.1 的四表结构，补齐两项照片关联索引和成员的 `gender` 列。升级不会修复损坏或不兼容的数据库。
- 目标父目录必须已存在。目标文件及同名 `-wal`、`-shm`、`-journal` 辅助文件均须不存在。脚本在目标目录内生成临时副本，检查通过后以硬链接发布，不覆盖已有文件。失败时退出码非零。演练宜使用停止写入的独立库，预留足够磁盘空间。
- 副本保留明文内容及成员身份信息，应存放在受保护的私有目录。切换前核对统计、身份和同步游标，并确认两台设备的缓存与所选恢复时间点相符。恢复到较早的时间点时，旧设备可能保留更新的数据和更高游标。
