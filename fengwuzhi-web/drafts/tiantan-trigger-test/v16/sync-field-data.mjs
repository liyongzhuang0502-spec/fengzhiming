import { copyFile, mkdir } from "node:fs/promises";

const source = new URL("./data/天坛三景点测试数据.json", import.meta.url);
const destination = new URL("./dist/data/", import.meta.url);
await mkdir(destination, { recursive: true });
await copyFile(source, new URL("field-route.json", destination));
