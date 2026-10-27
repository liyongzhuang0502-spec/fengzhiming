# 风物志

「风物志——景区随行解读」包含 Web、Android App 与微信小程序三种形态，提供景区浏览、全国搜索、路线规划、站点讲解与随行打卡。

## 工程目录

- `fengwuzhi-web/`：React + Vite Web 工程。
- `fengwuzhi-android/`：Android WebView 壳工程，内置 Web 资产与讲解音频，使用 Android Studio 打开。
- `app/`：Taro + React + TypeScript 微信小程序工程，同时支持 H5 预览。
- `风物志-打包发布说明.md`：构建、导入、签名、合法域名与发布说明。

## 本地构建

### Web

```bash
cd fengwuzhi-web
npm install
npm run build
```

### 微信小程序

```bash
cd app
npm install --legacy-peer-deps
npm run build
```

构建后使用微信开发者工具导入 `app/`，小程序包位于 `app/dist/weapp/`。

### Android

使用 Android Studio 打开 `fengwuzhi-android/`，等待 Gradle Sync 后构建 APK。

## 数据与隐私

地图服务 Key 仅由使用者在当前设备配置，不写入仓库。直线距离不冒充导航里程；步行道路数据不可用时会明确提示，不以直线兜底。
