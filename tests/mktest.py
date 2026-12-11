# Usage: python3 mktest.py <path/to/index.html> <path/to/test.html>
# Builds a test copy of the app that exposes simulation internals as window.__t for the Playwright scripts.
import sys
src,dst=sys.argv[1],sys.argv[2]
s=open(src).read()
i=s.rindex('}\n\n</script>')
s=s[:i]+'window.__t={S,T,C,nx,ny,step,route,CLOSED,pend,anchor,openEmg,nearestEdge,edgeMid,ABS,addClosure,ADJ,H,eta,etaText};\n'+s[i:]
open(dst,'w').write(s)
print('wrote',dst)
