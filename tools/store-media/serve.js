const http=require('http'),handler=require('serve-handler');
http.createServer((q,s)=>handler(q,s,{public:process.argv[2],rewrites:[{source:'**',destination:'/index.html'}]})).listen(+process.argv[3]||8099);
