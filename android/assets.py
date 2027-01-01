"""サイトの画面をアプリに入れる形にして out/assets/web に置く"""
import re,shutil,os
os.chdir(os.path.dirname(os.path.abspath(__file__)));W='out/assets/web';os.makedirs(W+'/icons',exist_ok=True)
s=open('../index.html',encoding='utf-8').read()
s=re.sub(r'<link rel="(manifest|preconnect|icon|apple-touch-icon)"[^>]*>\n','',s);s=re.sub(r'<link href="https://fonts[^>]*>\n','',s);assert 'fonts.googleapis.com/css' not in s
open(W+'/index.html','w',encoding='utf-8').write(s.replace('<script src="card.js"></script>\n',''))
for a,b in(('../app.js','app.js'),('../config.js','config.js'),('web/cloud.js','cloud.js'),('web/icon-192.png','icons/icon-192.png')):shutil.copy(a,W+'/'+b)

shutil.copytree('../fonts',W+'/fonts',dirs_exist_ok=True)

# アプリの名前は WorkOn。サイト側の名前は変えない
for f in('index.html','app.js'):
    p=W+'/'+f;t=open(p,encoding='utf-8').read();assert '作業タイマー' in t;open(p,'w',encoding='utf-8').write(t.replace('作業タイマー','WorkOn'))
