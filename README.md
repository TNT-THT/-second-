# 纯爱书架 · 洛谷选项站

一个托管在 **GitHub Pages** 上的静态纯爱视觉小说页（无需独立网址、无需服务器、无需构建）。

- **站内可玩**：3 篇本站原创短篇（成年角色、双洁设定、纯爱全年龄、无颜色内容），直接在网页里点击阅读、做选择。
- **站外导览**：收录官方公开发行的免费纯爱视觉小说，只链接官方商店页游玩正版；不转载原文、图片或音乐。
- **核心玩法**：每一个剧情选项在出现时，都会**随机对应一道洛谷题目**；只有粘贴该题的洛谷通过（Accepted）记录链接并通过核验，该选项才会从锁定变为可选。

## 发布到 GitHub Pages

本站通过 `.github/workflows/pages.yml` 用 GitHub Actions 自动部署：

1. 将本站合并到仓库的 `main` 分支（根目录已有 `index.html`）。
2. **首次启用（仅需一次，须由仓库维护者在浏览器中操作）**：打开
   <https://github.com/TNT-THT/-second-/settings/pages>，在 “Build and deployment”
   中把来源（Source）设为 **GitHub Actions** 并保存。
   （说明：`actions/configure-pages` 的 `enablement: true` 本想在首次运行时自动创建
   Pages 站点，但实测以集成令牌 / 工作流令牌通过 API 首次创建会被 GitHub 拒绝
   ——`Resource not accessible by integration`，因此这一步无法由自动化完成；
   启用之后，下面的自动部署即可正常工作。来源请保持为 GitHub Actions，不要改成
   branch，否则两者会冲突。）
3. 推送到 `main` 会自动触发 `Deploy site to GitHub Pages` 工作流：
   `actions/configure-pages` 配置 Actions 来源，随后上传并部署站点。
   也可在 Actions 页手动运行该工作流（workflow_dispatch）立即发布。
4. 在 Actions 页查看该工作流运行记录，成功后访问：
   <https://tnt-tht.github.io/-second-/>

之后每次推送到 `main` 都会自动重新发布。也可在 Actions 页手动运行该工作流（workflow_dispatch）。
`.nojekyll` 文件保证静态文件原样托管、不被 Jekyll 处理。

## 随机抽题与解锁规则

- **随机**：选项节点出现时，用 `crypto.getRandomValues`（拒绝采样，无取模偏差）对入门题库做 Fisher–Yates 洗牌后依次分配。同一组选项题目不重复、概率均等；题目在本篇内锁定（不能自选、不能换题、后退重进不重抽）；整篇重开才重新抽取。
- **题库**：`js/problems.js`，只登记题号、标题与洛谷官方链接，不转载任何题目原文。均为入门–普及-难度（P1001、B2001 等）。
- **解锁链接**：粘贴该题的洛谷单条评测记录链接 `https://www.luogu.com.cn/record/数字`，或带 `pid=本题号&status=12` 的记录列表链接（`status=12` = 只看 Accepted）。
- **核验两级**：
  - 🟢 已在线核验：本站成功读取到洛谷记录数据，且状态为 Accepted（12）、题号一致；不一致或未通过硬拒绝。
  - 🟡 格式核验 · 人工确认：洛谷因跨域/登录限制读不到数据时，须满足域名与链接格式且题号一致，并勾选真实性确认才解锁，徽章会明确标示等级。
- 本站不登录洛谷账号，不携带你的凭证发请求；也无法验证记录是否属于你本人，请诚实游玩。解锁与结局只保存在浏览器本地。

## 站内原创短篇（均保证的硬约束）

| 标题 | 主角 | 设定 |
| --- | --- | --- |
| 雨停之前 | 林晚 × 陈屿 | 大学校园 · 青梅竹马 · 雨天共伞 |
| 星图与晚自习 | 苏晴 × 陆恒 | 天文社 · 招新之夜 |
| 未寄出的明信片 | 沈栀 × 周亦舟 | 毕业旅行 · 小镇邮局 |

三篇均为双洁设定（男女主互为第一次恋爱）、纯爱全年龄；每篇含 2 个选项节点、3 个结局。

## 站外原作导览的筛选口径

只收录官方发行页显示为免费/免费本体的恋爱视觉小说，且官方商店页未见成人向内容描述；
明确标注成人内容、18+ 建议、性内容或裸露的作品不收录。各作的「双洁」属性与分级以官方页及完整剧情为准，
详细以页面内「站外原作导览」一节的声明为准。本站不转载任何作品的文本、美术、音乐素材。

## 导入端口：把现成视觉小说脚本接上洛谷锁

页面中「导入端口」一节可选择文件、拖放文件或粘贴文本导入，解析成功后预览节点/选项/结局统计与全部提示，
确认后加入书架并游玩。导入的每个选项都会自动套上与原创短篇相同的规则：出现时随机抽题、未通过对应洛谷题名前锁定。
导入作品只保存在浏览器 localStorage，可在书架卡片上导出 JSON 备份或删除；请只导入你有权使用的文本。

支持的通用格式（均只做静态解析、绝不执行源文件代码；HTML 标签转纯文本，宏/代码一律剥离并提示）：

| 格式 | 扩展名 | 支持的子集 |
| --- | --- | --- |
| Twine Twee | `.twee` `.tw` | `:: 段落`、`[[显示\|目标]]` 链接；有链接的段落生成选项，无出链段落成为结局；`<<宏>>` 剥离 |
| Ren'Py | `.rpy` | `label`、`define … Character(…)` 人名、`"对白"`、`menu:`、`jump`/`call`(按 jump)、`return`(结局)；Python/`$`/条件/场景语句剥离 |
| Ink | `.ink` | `=== knot ===`、`--- stitch ---`、`+`/`*` 选项（缩进正文）、`-> divert`、`-> END`、行尾 `# 标签`与 `// 注释` |
| 本站 JSON | `.json` | 单篇故事对象（含 `nodes`）或场景数组；字段会经清洗与重映射（防 `__proto__` 等危险 ID） |
| 通用 TXT | `.txt` `.md` | `@label 名` 分段、`名字：对白`、`选择：` 后跟 `- 选项 -> 目标段落` |

指向不存在目标的跳转会生成占位结局并在解析报告中点名。仓库 `samples/` 下有四种格式的原创示例
（`example.twee` / `example.rpy` / `example.ink` / `example.txt`），可在页面上一键载入试导入。
单个文件上限约 2 MB 文本、2,000 个节点。

## 文件结构

```
index.html      页面入口（GitHub Pages 从根目录托管）
styles.css      样式
favicon.svg     站点图标
404.html        Pages 自定义 404
.nojekyll       保证静态文件原样托管
js/luogu.js     链接解析 / 记录数据提取 / 密码学随机分配（纯逻辑，浏览器与测试共用）
js/problems.js  随机题库（仅题号、标题、官方链接）
js/stories.js   站内原创短篇脚本 + 站外导览数据
js/importers.js 通用格式导入解析器（Twee / Ren'Py 子集 / Ink 子集 / JSON / TXT），统一转换为内部剧情图并自动套洛谷锁
js/app.js       播放引擎、抽题锁定、解锁核验、本地存档、导入端口接线
samples/        四种格式的导入示例脚本
tests/logic.test.mjs  纯逻辑测试（node --test tests/logic.test.mjs）
```

## 本地查看与测试

```bash
# 任意静态服务器即可，例如：
python3 -m http.server 8000
# 打开 http://localhost:8000

# 纯逻辑测试（链接解析、记录判定、随机分配、剧情结构完整性、四种格式导入解析）
node --test tests/logic.test.mjs
```

## 如何新增一篇站内短篇

在 `js/stories.js` 的 `STORIES` 数组中增加一项，节点结构：

- 普通节点：`{ speaker, text, next }`
- 选项节点：`{ type:'choice', speaker, text, choices:[{label, sub, next, affection}] }`
- 结局节点：`{ type:'ending', endingTitle, speaker, text }`

每个选项会自动获得随机洛谷题并被锁定——新短篇同样保证需要通过对应题目的洛谷链接才能选择。
新增题目只需向 `js/problems.js` 的 `POOL` 添加 `{ pid, title, level }`（链接由题号自动生成）。
