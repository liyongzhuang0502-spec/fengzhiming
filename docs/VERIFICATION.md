# 验证清单（muse/complete-verifiable-v1，网页版为主）

分支：`muse/complete-verifiable-v1`，基于 `main c6d1ea4`，未合并到 main。
仓库本身保持干净：`dist/`、`node_modules/` 均在 `.gitignore` 内，未提交。

## 1. 构建与类型检查（已跑过，全部通过）
```bash
cd fengwuzhi-web
npm install        # 385 个包，约 8 秒；锁文件已改回 registry.npmjs.org
npm run build      # tsc -b && vite build，exit 0，1737 个模块，约 6 秒
```
产物：`dist/client/index.html`、`dist/client/assets/*.js`（372.78 kB）、
`dist/client/assets/*.css`（124.19 kB）、36 个预录音频齐全。
日志：`~/workspace/build-verify/complete-v1/web-build.log`

## 2. 轨迹预测单元验证（已跑过，8/8 通过）
```bash
# 用 esbuild 打包 src/lib/predict.ts + src/data/spots.ts 后跑断言
node /tmp/predict-test.mjs
```
覆盖：在午门预测午门；走过午门、在太和门附近朝北走预测太和殿；
无定位返回 null；全部走完返回 null；最后一站预测御花园。
日志：`~/workspace/build-verify/complete-v1/predict-test.log`

## 3. 预览冒烟测试（已跑过）
```bash
npm run preview -- --port 4173
curl -I http://localhost:4173/                        # 200
curl -I http://localhost:4173/audio/narration/wumen.mp3  # 200
```
首页、音频文件均可访问。

## 4. 用户自查步骤（浏览器，无 Key）
1. `npm run preview` 打开首页：主推按日期轮换（今天不一定是故宫），
   「现在能用什么」卡片应显示：内置功能可用；真实底图/搜索/步行“未配置”。
2. 任一内置景区详情页：每站展开后第一行是引号内的风趣导语；无道路数据时
   步行时间显示“待道路数据”，总时长不写成“约 X 小时”。
3. 「开始讲解」→ 允许定位：随行页出现“按你的轨迹，下一站可能是……”卡片，
   含原因、直线距离与置信度；走到一站半径内，该站记为到过，
   点过一次“开始主线导航”后会自动播放该站讲解。
4. 打开 `/walk/auto` 并拒绝定位：页面停在原地，显示原因与 6 个景区的手动选择，
   **不会**自动跳到故宫（构建产物中已无“已为你打开故宫”文案）。
5. 搜索非内置景区（如“深圳湾公园”）：无 Key 时明确提示搜索不可用，
   不会生成只有模板文案的假路线。
6. 动态景区（如有 Key 后搜索进入）：详情页顶部显示“在线景区 · 内容未核实”，
   电话缺失时显示“未提供”而非“—”。

## 5. 明确未验证 / 仍被阻塞
- 真实高德底图、全国搜索、步行道路、逐段导航、偏航重规划：无 Key，**未测试**，
  代码路径在无 Key 时明确返回不可用提示，不用直线代替道路。
- 小程序版构建：本分支只改了网页版；小程序构建结果沿用 2026-11-29 的验证（通过），
  本分支未重新跑小程序构建。
- Android 端：未跑 Gradle 构建；`MainActivity.kt` 只取最后一次已知位置的问题
  仍在，已记录在 `docs/keys-and-verification.md`，不在本分支网页版范围内。
- 深圳 / 香港 / 澳门景区：本分支**未新增**，因无核实过的坐标、地址与讲解来源；
  宁可不加，不加空壳景区。
- 风趣导语：36 站均已加 `hook`（TTS 会读，预录音频仍为原录音，见 `stopHooks` 注释）；
  重新录音不在本分支范围内。
