#!/usr/bin/env python3
"""Generate Chrome Web Store screenshots/promo tiles for AgentLeak.

Synthetic sample scenes only — fictional repo, redacted fake findings,
labelled "Sample". Palette matches website: paper/coral/teal light,
plum-charcoal dark. Run: python3 store/make-screenshots.py
"""
from PIL import Image, ImageDraw, ImageFont
import os

OUT = os.path.dirname(os.path.abspath(__file__))
B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
R = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
M = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"

PAPER=(250,246,238); INK=(20,24,29); CORAL=(255,90,60); TEAL=(12,124,116)
MINT=(221,238,231); PEACH=(255,227,214); CARD=(255,253,248); MUTED=(74,85,96)
DANGER=(180,35,24); DANGER_BG=(253,236,234); WARN=(138,90,0); WARN_BG=(255,243,214)
D_BG=(18,16,22); D_CARD=(28,24,36); D_TEXT=(245,239,228); D_MUTED=(201,192,178)
D_CORAL=(255,107,74); D_TEAL=(46,196,182); D_BORDER=(237,228,211)

def f(path,size): return ImageFont.truetype(path,size)
def rr(d,box,rad,fill=None,outline=None,width=1):
    d.rounded_rectangle(box,radius=rad,fill=fill,outline=outline,width=width)
def wrap(d,text,font,maxw):
    words,lines,cur=text.split(),[],""
    for w in words:
        t=(cur+" "+w).strip()
        if d.textlength(t,font=font)<=maxw: cur=t
        else: lines.append(cur); cur=w
    if cur: lines.append(cur)
    return lines
def para(d,x,y,text,font,fill,maxw,lh):
    for line in wrap(d,text,font,maxw):
        d.text((x,y),line,font=font,fill=fill); y+=lh
    return y
def pill(d,x,y,text,fill,fg,outline=None):
    font=f(B,20); w=d.textlength(text,font=font)+36
    rr(d,[x,y,x+w,y+40],20,fill=fill,outline=outline,width=2)
    d.text((x+18,y+8),text,font=font,fill=fg); return x+w
def brand(d,x,y,fg,scale=1):
    r=int(16*scale)
    d.ellipse([x,y,x+2*r,y+2*r],outline=CORAL,width=max(3,int(5*scale)))
    d.ellipse([x+r-5,y+r-5,x+r+5,y+r+5],fill=CORAL)
    d.text((x+2*r+14,y-4),"AgentLeak",font=f(B,int(34*scale)),fill=fg)

def panel(d,x,y,w,dark,repo,score,verdict,vcolor,rows,footer,h=640):
    bg=D_CARD if dark else CARD; fg=D_TEXT if dark else INK
    mut=D_MUTED if dark else MUTED; bord=D_BORDER if dark else INK
    rr(d,[x+8,y+8,x+w+8,y+h+8],24,fill=(0,0,0) if dark else INK)
    rr(d,[x,y,x+w,y+h],24,fill=bg,outline=bord,width=3)
    brand(d,x+28,y+26,fg,0.85)
    pill(d,x+w-150,y+24,"Sample",INK if not dark else D_TEXT,PAPER if not dark else D_BG)
    d.text((x+28,y+92),f"Report — {repo}",font=f(B,24),fill=fg)
    d.text((x+28,y+128),score,font=f(B,64),fill=vcolor)
    sw=d.textlength(score,font=f(B,64))
    d.text((x+44+sw,y+162),verdict,font=f(B,26),fill=vcolor)
    yy=y+222
    for title,sub,sev,sevcol,sevbg in rows:
        rr(d,[x+28,yy,x+w-28,yy+104],16,fill=sevbg,outline=bord,width=2)
        d.text((x+48,yy+14),sev,font=f(B,18),fill=sevcol)
        d.text((x+48,yy+42),title,font=f(B,23),fill=fg)
        d.text((x+48,yy+72),sub,font=f(M,19),fill=mut)
        yy+=122
    para(d,x+28,yy+4,footer,f(R,21),mut,w-56,29)

def shot1():
    im=Image.new("RGB",(1280,800),PAPER); d=ImageDraw.Draw(im)
    pill(d,64,56,"CHROME EXTENSION · FREE",MINT,TEAL,INK)
    y=para(d,64,130,"Your AI agent may have leaked your keys.",f(B,58),INK,560,68)
    para(d,64,y+16,"One click on any GitHub repo. Simple-English report, fix steps, and a ready prompt for your AI CLI.",f(R,27),MUTED,540,38)
    rr(d,[64,520,330,592],36,fill=CORAL,outline=INK,width=3)
    d.text((96,540),"◉ Check leaks",font=f(B,28),fill=INK)
    d.text((64,628),"Scan runs locally · secrets never stored",font=f(B,22),fill=TEAL)
    panel(d,680,72,536,False,"acme/api-server","100/100","Clean",TEAL,
          [("No leaked secrets found","8 agent files scanned","✓ CLEAN",TEAL,MINT),
           ("Permissions look safe","No allow-all rules","✓ OK",TEAL,MINT)],
          "What happened: nothing leaked in the files we checked. Keep it that way — scan before you commit.")
    im.save(f"{OUT}/screenshot-1-clean-report.png")

def shot2():
    im=Image.new("RGB",(1280,800),PEACH); d=ImageDraw.Draw(im)
    pill(d,64,56,"ANALYSED REPORT",CARD,CORAL,INK)
    y=para(d,64,130,"See exactly what leaked — redacted.",f(B,56),INK,560,66)
    para(d,64,y+16,"What happened, how bad it is, and what to do first. Secret values are never shown or stored.",f(R,27),MUTED,540,38)
    d.text((64,560),"Rotate first. Then clean. Then re-check.",font=f(B,26),fill=INK)
    panel(d,680,72,536,False,"acme/client-app","38/100","Critical",DANGER,
          [("API key in MCP config",".mcp.json · sk-ant-…redacted","CRITICAL",DANGER,DANGER_BG),
           ("Database password in command",".claude/settings.local.json","CRITICAL",DANGER,DANGER_BG),
           ("Local settings tracked in git",".cursorrules · warning","WARNING",WARN,WARN_BG)],
          "Do this now: rotate both secrets first — deleting files is not enough.")
    im.save(f"{OUT}/screenshot-2-critical-report.png")

def shot3():
    im=Image.new("RGB",(1280,800),D_BG); d=ImageDraw.Draw(im)
    pill(d,64,56,"FIX IT WITH YOUR AI",D_CARD,D_TEAL,D_BORDER)
    y=para(d,64,130,"Hand the fix to your AI agent.",f(B,58),D_TEXT,560,68)
    para(d,64,y+16,"One copyable prompt for Claude Code, Cursor or Codex. No secret values inside — ever.",f(R,27),D_MUTED,540,38)
    rr(d,[64,490,616,672],20,fill=(11,9,16),outline=D_BORDER,width=2)
    lines=["$ claude \"$(cat agentleak-fix.md)\"","","1. Rotate exposed keys (dashboard)","2. Remove secrets, add .env + .gitignore","3. Re-check with AgentLeak"]
    yy=516
    for ln in lines:
        d.text((92,yy),ln,font=f(M,19),fill=D_TEAL if ln.startswith("$") else D_TEXT); yy+=32
    panel(d,680,72,536,True,"acme/client-app","38/100","Critical",D_CORAL,
          [("API key in MCP config",".mcp.json · redacted","CRITICAL",(255,154,138),(58,29,34)),
           ("Fix prompt ready","agentleak-fix.md · copy or download","READY",D_TEAL,(18,59,54))],
          "Dark mode included. The report stays simple even when the leak is not.")
    im.save(f"{OUT}/screenshot-3-fix-prompt-dark.png")

def shot4():
    im=Image.new("RGB",(1280,800),MINT); d=ImageDraw.Draw(im)
    pill(d,64,56,"BEFORE YOU COMMIT",CARD,TEAL,INK)
    y=para(d,64,130,"Scan a local folder. Nothing uploads.",f(B,56),INK,620,66)
    steps=[("1","Pick your project folder","Only agent config files are read, on this device."),
           ("2","Get the report","Score, redacted findings, fix steps."),
           ("3","Fix, then commit clean","Hand the prompt to your AI CLI.")]
    yy=430
    for n,t,s in steps:
        d.ellipse([64,yy,116,yy+52],fill=CORAL,outline=INK,width=3)
        d.text((82,yy+10),n,font=f(B,28),fill=INK)
        d.text((140,yy-2),t,font=f(B,27),fill=INK)
        d.text((140,yy+36),s,font=f(R,22),fill=MUTED); yy+=104
    panel(d,720,72,496,False,"my-project (local)","92/100","Warning",WARN,
          [("Unpinned MCP server",".mcp.json · pin a version","WARNING",WARN,WARN_BG),
           ("No secrets found","12 agent files scanned","✓ CLEAN",TEAL,MINT)],
          "Folder scan makes zero network calls. Your code never leaves your machine.")
    im.save(f"{OUT}/screenshot-4-folder-scan.png")

def promo():
    im=Image.new("RGB",(440,280),PAPER); d=ImageDraw.Draw(im)
    brand(d,32,30,INK,0.9)
    para(d,32,104,"Did your AI agent leak your keys?",f(B,36),INK,376,44)
    rr(d,[32,206,238,254],24,fill=CORAL,outline=INK,width=3)
    d.text((56,218),"◉ Check leaks",font=f(B,22),fill=INK)
    d.text((256,220),"Free",font=f(B,24),fill=TEAL)
    im.save(f"{OUT}/promo-tile-440x280.png")

def marquee():
    im=Image.new("RGB",(1400,560),D_BG); d=ImageDraw.Draw(im)
    brand(d,72,64,D_TEXT,1.1)
    y=para(d,72,150,"Your AI coding agent may have leaked your keys.",f(B,54),D_TEXT,760,64)
    para(d,72,y+12,"Check any GitHub repo in one click. Redacted report, fix prompt, proof of closure.",f(R,25),D_MUTED,720,36)
    rr(d,[72,452,340,520],34,fill=D_CORAL,outline=D_BORDER,width=3)
    d.text((104,470),"◉ Check leaks",font=f(B,27),fill=(32,16,9))
    panel(d,884,40,444,True,"acme/api-server","100/100","Clean",D_TEAL,
          [("No leaked secrets","8 agent files scanned","✓ CLEAN",D_TEAL,(18,59,54))],
          "Sample report. Scan runs locally.",h=480)
    im.save(f"{OUT}/marquee-1400x560.png")

for fn in (shot1,shot2,shot3,shot4,promo,marquee): fn()
print("done")
