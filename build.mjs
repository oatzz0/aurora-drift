import {build} from 'esbuild'
import {readFile,writeFile} from 'node:fs/promises'
const read=path=>readFile(path,'utf8')
const bundle=await build({entryPoints:['src/main.js'],bundle:true,format:'iife',target:'es2021',minify:true,write:false,loader:{'.png':'dataurl'},legalComments:'none',define:{__QA__:String(process.argv.includes('--test'))}})
const script=bundle.outputFiles[0].text.replace(/<\/script/ig,'<\\/script')
const css=await read('src/style.css')
const license=await read('node_modules/three/LICENSE')
const html=(await read('src/ui.html')).replace('/*CSS*/',()=>css).replace('/*JS*/',()=>script).replace('</html>',()=>'<!--\n'+license+'\n-->\n</html>')
await writeFile(process.argv.includes('--test')?'tests/qa.html':'index.html',html)
console.log('Aurora Drift · '+(Buffer.byteLength(html)/1048576).toFixed(2)+' MB')
