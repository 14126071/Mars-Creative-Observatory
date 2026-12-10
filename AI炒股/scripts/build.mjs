import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
const str=p=>readFile(p,'utf8');
let html=(await str('src/index.template.html')).replace(/^---[\s\S]*?---\s*/,'');
const ui=stripTypeScriptTypes(await str('src/ui.ts'));
const css=await str('src/styles/ledger.css');
html=html.replace('</head>',()=>'<style>'+css+'</style></head>')
 .replace('<script src="../ui.ts"></script>',()=>'<script type="module">'+ui.replace(/<\/script/gi,'<\\/script')+'</script>');
await mkdir('dist',{recursive:true});
await writeFile('dist/index.html',html);
console.log('dist/index.html：不包含账本数据');
