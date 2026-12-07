P09 最小交互原型 V6｜运行说明

1. 解压 ZIP，在浏览器里打开 P09-V6/dist/index.html。
2. 如果浏览器限制本地文件，进入 P09-V6 文件夹，在终端运行
   python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
   然后打开 http://127.0.0.1:8000/ 。Windows 也可使用 py -m http.server。
3. 无需安装前端依赖、构建或联网。HTML 内含 CSS、JavaScript、SVG
   图标与示意地图，以及示例讲稿和对话数据。
4. 可从 P09 进入 P10 讲解列表、P14 地图、P13「问讲解员」。
   从本地服务进入 /#review 可选择模拟位置。
   音频用静音时间轴演示，定位和路线是示意数据，问答为模拟交互。

文件
- dist/index.html：V6 全部页面源码和内嵌素材。
- .openai/hosting.json：原 Sites 静态托管配置，本地运行时无需配置。
- README.txt：本说明。

源码提交 e4b67b246eb94279ea8156074613a325fef1e1bf
