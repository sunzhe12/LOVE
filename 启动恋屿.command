#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e 'if(+process.versions.node.split(".")[0]<24)process.exit(1)'; then
  echo '请先安装 Node.js 24 或更新版本。'
  exit 1
fi
if [[ ! -f dist/index.html ]]; then
  echo '请先运行 npm ci 和 npm run build'
  exit 1
fi
echo '请在浏览器打开下方本机地址。按 Control+C 停止服务。'
exec node server/index.mjs
