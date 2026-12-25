# DawnUI Free

Node.js 22.13+ · HTML / React / CLI

下载后在项目中安装本地包。Install the downloaded archive in your project.

```sh
npm install ./dawnui-0.1.0.tgz
npx dawnui list
npx dawnui list --collection 08
npx dawnui search "玻璃" --json
npx dawnui get cut-room
npx dawnui add cut-room merge-drops --dir public/dawnui
npx dawnui export pocket-print ./favorite.html
```

默认输出到 ./dawnui，文件名使用当前 ID。保留已有文件。打开 HTML 可离线运行和编辑。
The CLI writes editable standalone HTML. Existing files are preserved. Legacy IDs resolve to current names.

### React 18+

```jsx
import CutRoom from 'dawnui/react/cut-room'
// or import { CutRoom } from 'dawnui/react'

export default function Demo() {
  return <CutRoom title="剪辑" width="100%" height={460} />
}
```

每个 React 组件使用 iframe 的 srcDoc 加载原始 HTML，可设置标题、尺寸和样式。按路径导入可只加载所选组件。
React embeds the original self-contained document in an iframe. Use direct imports for smaller bundles.

### JavaScript

```js
import source from 'dawnui/html/merge-drops'
import { search, get, html } from 'dawnui'
console.log(search('玻璃'), get('shred-to-delete'))
const documentSource = await html('cut-room')
```

Use the two-digit collection number for filters. The set field is the website URL parameter.
合集筛选使用两位展示编号，set 为网站地址参数。

PolyForm Noncommercial 1.0.0 · 仅限非商业使用，商业使用需另行授权。See LICENSE.md.
