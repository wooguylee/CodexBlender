// Copy the local viewer and its observing data into one portable file.
const fs=require('node:fs'), path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const name=process.argv[2]||'sunlit-apartment-v001';
if(!/^[a-z0-9-]+$/.test(name))throw Error('Use a new lower-case file name without an extension.');
const target=path.resolve(__dirname,'../../outputs/apartment-light');
fs.mkdirSync(target,{recursive:true});
const html=read('index.html').replace(/<script src="([a-z]+\.js)"><\/script>/g,
  (_,source)=>'<script>\n'+read(source)+'\n</script>');
if(html.includes('<script src='))throw Error('Unbundled script');
const file=path.join(target,name+'.html');
fs.writeFileSync(file,html,{encoding:'utf8',flag:'wx'});
console.log(file);
