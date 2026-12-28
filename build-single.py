# Packs the whole game into one offline file: python3 build-single.py [output.html]
import base64,re,sys,os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'public')); rd=lambda f:open(f,encoding='utf-8').read(); b64=lambda f:base64.b64encode(open(f,'rb').read()).decode()
s=rd('index.html'); s,n=re.subn(r'<link rel="stylesheet" href="https://fonts[^>]+>',lambda m:"<style>@font-face{font-family:'Baloo 2';font-weight:400 800;src:url(data:font/woff2;base64,"+b64('fonts/baloo2.woff2')+") format('woff2')}</style>",s); assert n==1
pics='{'+','.join(f'"{i}":"data:image/jpeg;base64,{b64(f"map-{i}.jpg")}"' for i in ['city','forest','school','mountain','factory'])+'}'
s=s.replace('<!--SERVER-->','<script>window.ICE_PICS='+pics+'</script>')
def js(m):
    c=rd(m[1])
    if m[1]=='main.js':
        c,k=re.subn(r'`map-\$\{m\.id\}\.jpg`','ICE_PICS[m.id]',c); assert k==3,k
    return '<script>\n'+re.sub(r'</(script)',r'<\\/\1',c,flags=re.I)+'\n</script>'
s,n=re.subn(r'<script src="([^"]+)"></script>',js,s); assert n==9,n
open(sys.argv[1] if len(sys.argv)>1 else '../ice-water.html','w',encoding='utf-8').write(s)
