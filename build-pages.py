# Builds docs/ for GitHub Pages: the website, the game and the Android app. No server needed.
import os,re,shutil,glob
os.chdir(os.path.dirname(os.path.abspath(__file__))); shutil.rmtree('docs',ignore_errors=True); os.makedirs('docs/fonts')
for f in glob.glob('public/*.js')+glob.glob('public/*.jpg')+['public/font.css','public/ice-water.apk']: shutil.copy(f,'docs/')
for f in glob.glob('public/fonts/*'): shutil.copy(f,'docs/fonts/')
s=open('public/index.html',encoding='utf-8').read(); s,n=re.subn(r'https://fonts\.googleapis\.com[^"]+','font.css',s); assert n==1; open('docs/play.html','w',encoding='utf-8').write(s.replace('<!--SERVER-->\n',''))
s=open('public/site.html',encoding='utf-8').read()
for a,b in [('href="/play"','href="play.html"'),('href="/ice-water.apk"','href="ice-water.apk"'),("Pick a username nobody else has. Your coins, items and level stay with that login on the website and in the app.","Pick your username and start earning. Your coins, items and level are saved on your device.")]: assert a in s,a; s=s.replace(a,b)
open('docs/index.html','w',encoding='utf-8').write(s); open('docs/.nojekyll','w').close(); print('docs/ is ready')
