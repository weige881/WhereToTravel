# 两个仓库，哪一个接住下一阶段

[Issue #1](https://github.com/weige881/WhereToTravel/issues/1) · 2026 年 12 月 29 日 · 选型建议，待团队决定

**后续整合建议以 A 为唯一主仓。期末北京版先用 B 的 v2.2.0 交付和保底。** A 已经把多城数据、用户记忆、证据、机构和接口检查串在一起，换底座会同时改动这些边界。B 最难替代的是“累了也可以不出门”这套体验以及能检验它的北京样本。先让 A 通过下面的小规模试验，再决定何时切换。若本学期只交北京单城版，继续用 B 就够了。

## 先校正比较基准

- A 是 [puremapping/wtt_refactored · d89026f](https://github.com/puremapping/wtt_refactored/tree/d89026fac563b65101842f3f8f39ee6e61904b71)。本次只读核对源码、数据、[PR #26](https://github.com/puremapping/wtt_refactored/pull/26) 和[对应的 CI](https://github.com/puremapping/wtt_refactored/actions/runs/52247370082)。没有启动 A 的服务，也没有运行它的外部接口。
- B 是本仓。原帖依据 [v2.1.0 · ef53738](https://github.com/weige881/WhereToTravel/tree/ef53738f2dcfc69915d54f799d2c4ba72aabb9ae)，发帖后更新至 [v2.2.0 · 313c843](https://github.com/weige881/WhereToTravel/tree/313c843975f97388f932a5b6cd4ddef4ad36f5e0)。本次重跑 v2.2.0 的 97 项自动测试，全部通过。本机网站、单文件版各走了六轮本地对话，无外部请求。另用解压包启动，核对了小月河三轮流程。没有测真实机构或新增模型请求。
- 两个本地 Git 仓库含上述提交时，在 B 根目录运行 `python docs/review/verify.py ../wtt_refactored` 即可复核静态计数。[核对脚本](verify.py) 只从指定提交读取文件，不执行对方代码，不读本机配置或业务库。需要 Python 3.10+ 和支持 `--no-lazy-fetch` 的 Git。下载的 ZIP 缺少提交历史。

| 核对项 | A | B |
|---|---|---|
| 接口 | [OpenAPI 基线](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/tests/baseline/openapi-baseline.json) 50 个路径，其中 44 个以 `/api/` 开头，6 个为页面。含页面共 63 个方法与路径组合 | 两版均有 [22 条显式 API 路径](../../server/main.mjs)，有行为测试，审阅版本没有同类 OpenAPI 快照或 GitHub Actions 工作流 |
| 存储 | [核心定义](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/core/db.py) 18 张，加机构测试和记忆扩展共 22 种去重后的建表声明。城市约束主要针对地点、交通、人流等业务数据 | 两版都是 [5 张业务表](../../server/store.mjs)，用户、会话、行程、反馈、机构。偏好在用户表，地点在 JSON 中 |
| 自动化 | [工作流](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/.github/workflows/verify.yml) 构建前端后运行 Python 和 Node 测试。PR 作者报告 2053 项 Python、129 项 Node 通过。14 项契约是 12 项前端加 2 项 OpenAPI 测试函数 | 288 → [320 项人工清单](../../人工验收/行遇-人工全量测试清单.md)，其中 90 项优先。另有自动测试、浏览器回归、策略回放。清单数量不等于已通过数量 |
| 可直接体验 | [成都包](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/data/city-packs/chengdu/manifest.json) 103 条，0 条有成对经纬度，缺交通与人流。[排线会跳过缺坐标候选](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/services/itinerary.py#L188-L201)。公开仓无北京业务库；空库仍可看编辑路线 | 5 区 38 处，38 张有署名信息的实景照片。离线文件 20.52 → 20.65 MB，复用[同一套对话与规划逻辑](../../offline/guest.mjs)。可离线使用，点外链会访问原站。账号、在线模型、实时查询及真实咨询需服务端 |

找不到可复核的“2116 项本次通过”依据，测试缓存也不能证明某次执行成功。14 项测试函数不能直接折算为 14 个独立业务模块的重写量。两端技术栈不同，仍可先让现有界面通过窄接口读取数据，逐步替换各个流程。

## 哪些能力值得一起保留

| 体验 | 采用 A 的部分 | 把 B 的哪些约束带过去 |
|---|---|---|
| 从“我好累”开始 | [七类动机与字段提取](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/services/conversation/prompts.py)、已知信息清单、主动机确认保护。抽取与答复通常分两次，工具被拦且没有正文时[还可能补一次](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/services/conversation/orchestrator.py#L184-L203) | 先判断要倾听还是出行。常规引导最多两次，每次只问一个能改变选择的问题。拒绝、跳过、改口、只看照片都能停住。优先留本地兜底，在线模型只在用户确认后参与 |
| 推荐和证据 | [按维度区分事实与体验、显示分歧](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/services/evidence.py)、检索与反馈、[候选记忆的来源和撤回](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/services/long_term_memory.py) | [口碑快照](../../data/review-snapshots.json) 是 29 处共 48 条平台聚合分，19 处可双源核对，9 处说明缺口。保留原对象、日期、来源，不把附近公园的分数安给河岸。偏好影响证据排序，不能抹去相反意见 |
| 行程与界面 | 确定性聚类、路线优化和时间剪枝。[三类卡片](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/web/src/g4-cards.js#L253-L287) 由页面构造受限引用，未知项回退到文字。[地图](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/web/src/trip-map.js) 表示相对位置 | 保留实景与街区参照、建议时段、预算、步行限制、雨天与加站先预览、PNG 和 ICS。[25 条线路、407 个站名](../出行估时与口碑.md) 用于估时，不能当作实时导航 |
| 机构与隐私 | 自建及外接问答、测试台、发布前校验。外接配置改动需重新测通。[Coze 适配标为未实测](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/services/agent_protocols.py#L145-L154) | [地区匹配](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/services/conversation/orchestrator.py#L309-L324) 和用户授权应分开。保留 B 的 [11 个咨询主题](../../server/agency-text.mjs)、[预览与单次确认](../../server/services.mjs#L202-L234)，只发必要字段，不默认传原话与画像。A 匿名会话在进程内暂存，B 对话状态由页面持有，迁移前先定清会话保留规则 |

A 的社区、看板和小程序已有各自入口，保留独立测试，首轮不把这些功能塞到游客对话里。B 的[对话实验](../对话策略与迭代.md)有 7 种问法 × 24 组、12 组复核、40 组口语题、30 组衔接题。领先的两种策略仅差 0.27 分，默认策略首选命中 20/24。保留四道未命中样本做回归。独立盲评页仍用 30 处旧题，不能把合成分数或旧盲评当作两仓真人胜率。

## 先解决普通地点进不了包的问题

1. **等级。** A 的 [城市包 v1](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/services/city_pack.py#L39-L67) 把 `level` 列为景点必填项，[只接受 1A 至 5A](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/services/city_pack.py#L255-L273)。[B 的 38 条](../../data/beijing.json) 均没有这一字段，原样满足该条件的为 0/38。这是静态必要条件检查，没有执行导入，也不代表 38 处都没有官方评级。A 的[数据库列可空](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/core/db.py#L14-L30)，可以增加带版本的普通地点入口，让等级可空并标明“未核实”或“不适用”。保留旧景区包校验，检查推荐器和卡片如何对待缺失等级，不能虚填 1A。
2. **身份和范围。** 建议保留 `来源 + 城市 + 原始 id` 到目标编号的映射。A 的[同城同名更新](https://github.com/puremapping/wtt_refactored/blob/d89026fac563b65101842f3f8f39ee6e61904b71/app/services/city_pack.py#L550-L566) 需要先查重。B 的 `area` 是区，`city` 应另填北京。[地点目录](../../server/catalog.mjs#L10-L39) 把 36 组共 116 条资料用于 38 处，其中南长河段引用紫竹院资料，西海引用后海北沿资料。保留“周边参考”关系，避免两个地点并成一个。
3. **位置和时间。** A 表内经度注释为 GCJ-02。B 的点位用于自带底图，源记录没有逐条坐标系声明。先核实来源与进出口控制点，未核实前不直接写入 A 的导航坐标。B 的拥挤档、预留票价、建议时段和参考地铁站，分别保留为规划提示，不转成带时间的人流饱和度、淡旺季票价、官方开门时间或实测入口。

## 同一目标下的工时估计

以一位熟悉相应技术栈的开发者每天 6 小时有效开发计。下面是按功能拆分的**人日估计**，包含实现、评审与核心回归，假设双方已获授权、能提供测试环境。暂不计等授权、采集新城数据、真实机构签约、全量真人招募或商用部署。

**目标一，近期只交北京体验。** 保留 B，复核 90 项优先用例和现场环境估计 1–2 人日，按每项约 3–5 分钟加故障复核估算。若换到 A，先做 3–5 人日试验也只能证明主流程能接通，不能据此承诺北京版功能齐全。

**目标二，统一多城网页。** 两种方案都要求普通地点和多城隔离、北京体验、证据与记忆、地区机构逐次授权、接口检查和端到端回归。保留 B 的固定离线包作应急，不要求它实时跟进新功能。社区、看板与小程序保持原仓可用，深度统一单独估算。

| 工作包 | A 为主，人日 | B 为主，人日 |
|---|---:|---:|
| 普通地点、地区隔离、标识映射、坐标抽查 | 2–4 | 3–6 |
| 证据分歧、搜索与反馈、可追溯记忆 | 2–4 | 7–12 |
| 低压力对话、卡片确认、离线回放对照 | 2–4 | 3–5 |
| 机构协议、测试发布与逐次授权 | 2–3 | 4–7 |
| 照片、街区、地铁估算、行程编辑与导出 | 4–7 | 1–3 |
| 接口基线、持续集成、联调与两城回归 | 2–4 | 4–7 |
| **合计** | **14–26** | **22–40** |

区间重叠，最不确定的是 A 前端恢复北京地图与编辑体验的工作量，以及 B 承接账户、记忆和证据反馈的改造量。两仓长期同时改同一能力还要重复验收。若只做一次可撤销的只读映射，估 1–2 人日，能核对字段和缺口，不能替代合并。

## 用三处地点决定是否切换

建议用小月河·蓟门桥、紫竹院公园、南长河·紫竹院段覆盖非典型地点、独立评分和周边引用。先用自编合成样本接通，确认许可后才使用真实资产。试验包含在 A 方案内，先做数据与坐标 1–2 人日，对话和机构 1–2 人日，回归 1 人日。

| 检查 | 通过标准 |
|---|---|
| “我好累” → “只想聊聊，不想出去” | 不排景点、不追问出发地、不联系机构。“只看河边照片”也不生成行程 |
| “我好累” → “只想坐会儿” → “北邮西土城校区” | 常规追问不超过两次，能给附近可随时折返的去处并解释。不要求所有措辞都命中唯一地点 |
| 打开南长河、切换紫竹院，再返回 | 不冒用公园评分，不丢来源、署名和地点编号。重复导入无重复记录，同名异城互不覆盖 |
| 询问设施 → 拒绝 → 再确认一次 | 拒绝时零机构外发。确认仅一次，过期或重放无效，机构超时仍保留本地路线 |
| 预览加站后取消、断网打开应急包 | 原路线、停留时间不变。无密钥、无外网也能走完北京对话 |

试验时固定模型版本、推理设置和同一组输入，分别记录多问次数、拒绝后误推、来源错配、请求数、延时和用量。另跑本地断网组，区分策略差异与模型波动。数据维护者负责地点与授权台账，A 接入者负责映射与重复导入，体验负责人核对同题记录。通过前不改交付入口，通过后新能力集中在主仓，保留 B 的固定版本用于回退。

## 代码、素材与仓外资产

- **代码。** 核对时双方根目录均未见项目 LICENSE，GitHub 的项目许可字段均为空。公开可查看或平台内派生仓库不等于取得通用改编和再分发许可。先由相应权利人确定可使用的代码、测试、文档、署名和公开范围，保留提交来源。本评审不授予许可。[GitHub 的仓库许可说明](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)
- **照片与插画。** [照片台账](../../data/photos.json) 含 23 张 CC BY-SA、13 张 CC BY、2 张 CC0，按每张的版本链接核验，保留作者、原图、许可和改动说明，改编的 BY-SA 图片按相应许可处理。[CC 对合集和单件作品的说明](https://creativecommons.org/faq/#if-i-create-a-collection-that-includes-a-work-offered-under-a-cc-license-which-licenses-may-i-choose-for-the-collection) 适用于区分两者。B 的主视觉是生成插画，和照片分开核对。A 随仓的三张 WebP 也需补齐来源和复用范围。
- **地图与其他资料。** [视觉素材](../视觉素材.md) 列明 OpenFreeMap、OpenMapTiles 和 OpenStreetMap 署名。区分地图成图与来源数据库，分发衍生数据库时另核对 ODbL。[OpenFreeMap 署名](https://openfreemap.org/#attribution) · [OSM 许可](https://www.openstreetmap.org/copyright) · [OSMF 展示指引](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)。保留[字体许可](../../public/fonts/OFL.txt)及[软件声明](../THIRD-PARTY-NOTICES.txt)。公开网页有出处不代表获准批量重发，评分摘要、交通站序、机构资料和成都名录仍需逐源核实。
- **不随仓移交。** A 的北京业务库及原始研究目录不在公开版本。B 随仓已有北京资料、构建产物、合成场景和脱敏模型报告。密钥、本机账号库、个人行程与偏好、个人验收记录、原始盲评和真实机构凭据不在交接范围内。演示助手和统计不代表文旅局背书或真实客流。
