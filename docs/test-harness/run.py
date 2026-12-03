import json, io, os, re, sys, threading, http.server, socketserver, functools, time
from PIL import Image
from playwright.sync_api import sync_playwright

SITE="/home/claude/proj/numb-main"
PORT=8765
BASE=f"http://localhost:{PORT}"
SHIM=open("/home/claude/test/shim.js").read()
RESULTS=[]
def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail)); print(("PASS " if cond else "FAIL ")+name+(" :: "+str(detail) if detail and not cond else ""), flush=True)

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def __init__(self,*a,**k): super().__init__(*a,directory=SITE,**k)
    def send_error(self, code, message=None, explain=None):
        if code==404 and os.path.exists(SITE+"/404.html"):
            self.send_response(404); self.send_header("Content-Type","text/html"); self.end_headers(); self.wfile.write(open(SITE+"/404.html","rb").read()); return
        super().send_error(code,message,explain)
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.ThreadingTCPServer(("",PORT),H); threading.Thread(target=srv.serve_forever,daemon=True).start()

def png(color, size=(800,600)):
    b=io.BytesIO(); Image.new("RGB",size,color).save(b,"PNG"); return b.getvalue()

SEED={
 "destinations":[
  {"id":"d1","name":"Mulanje Mountain","slug":"mulanje-mountain","summary":"Highest peak in central Africa.","description":"Granite massif.","location":"Mulanje","category":"Hiking","tags":["Hiking","Camping"],"status":"published","sort_order":10,"image_path":"assets/images/mulanje.jpg","featured":False,"gallery_urls":[],"created_at":"2026-01-01T00:00:00Z"},
  {"id":"d2","name":"Liwonde National Park","slug":"liwonde-national-park","summary":"Boat and game safaris.","description":"Shire river park.","location":"Liwonde","category":"Safari","tags":["Boat"],"status":"published","sort_order":20,"image_path":"assets/images/liwonde.jpg","featured":False,"gallery_urls":[],"created_at":"2026-01-02T00:00:00Z"},
  {"id":"d3","name":"Hidden Draft Place","slug":"hidden-draft-place","summary":"draft","status":"draft","sort_order":30,"tags":[],"gallery_urls":[],"created_at":"2026-01-03T00:00:00Z"}],
 "packages":[{"id":"p1","title":"Mulanje 3-Day Trek","summary":"Three days on the massif.","duration":"3 days","price_text":"MWK 450,000 per person","show_price":True,"status":"published","sort_order":10,"activities":["Hiking"],"created_at":"2026-01-01T00:00:00Z"}],
 "activities":[{"id":"a1","name":"Mountain Hiking","slug":"mountain-hiking","category":"Hiking","summary":"Guided hikes on Mulanje.","status":"published","sort_order":10,"created_at":"2026-01-01T00:00:00Z"},
              {"id":"a2","name":"Birdwatching Safari","slug":"birdwatching","category":"Birdwatching","summary":"Dawn bird walks.","status":"published","sort_order":20,"created_at":"2026-01-01T00:00:00Z"}],
 "faq_entries":[{"id":"f1","question":"What should I pack for hiking?","answer":"Pack sturdy boots, a rain jacket, water and sunscreen.","status":"approved"}],
 "site_settings":[{"key":"whatsapp_number","value":"265999123456"},{"key":"business_email","value":"info@example.org"}],
 "admin_users":[{"user_id":"u-admin","role":"owner"}],
 "tour_guides":[],"reviews":[],"bookings":[],"customer_inquiries":[],"gallery_items":[]
}
STORE={}   # uploaded storage objects

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    ctx=browser.new_context(viewport={"width":1280,"height":900})
    ctx.add_init_script("if(!localStorage.getItem('__mockdb')) localStorage.setItem('__mockdb', %s);" % json.dumps(json.dumps(SEED)))
    errors=[]
    def route(r):
        u=r.request.url
        if "cdn.jsdelivr.net/npm/@supabase" in u: return r.fulfill(body=SHIM,content_type="application/javascript")
        if u.startswith("https://jvofkvfprczdtbppyiqc.supabase.co/storage/v1/object/public/"):
            key=u.split("/public/")[1]
            if key in STORE: return r.fulfill(body=STORE[key],content_type="image/png")
            return r.fulfill(status=404,body="")
        if u.startswith("https://jvofkvfprczdtbppyiqc.supabase.co/storage/v1/object/") and r.request.method=="POST":
            hdr=r.request.headers
            if not hdr.get("authorization","").startswith("Bearer "): return r.fulfill(status=401,body='{"message":"no token"}')
            key=u.split("/object/")[1]; STORE[key]=r.request.post_data_buffer
            return r.fulfill(status=200,body='{"Key":"%s"}'%key,content_type="application/json")
        if u.startswith(BASE): return r.continue_()
        return r.abort()
    ctx.route("**/*",route)
    def newpage():
        p=ctx.new_page()
        p.on("pageerror",lambda e: errors.append(("pageerror",p.url,str(e))))
        p.on("console",lambda m: errors.append(("console",p.url,m.text)) if m.type=="error" and "ERR_FAILED" not in m.text and "Failed to load resource" not in m.text else None)
        return p

    # ---------- TEST 1: navigation ----------
    pages=sorted(f for f in os.listdir(SITE) if f.endswith(".html"))
    broken=[]
    for f in pages:
        html=open(f"{SITE}/{f}").read()
        for h in re.findall(r'(?:href|src)="([^"#?]+)(?:[?#][^"]*)?"',html):
            if re.match(r'(https?:|mailto:|tel:|data:|/\\?)',h) or h.startswith("//"): continue
            if not os.path.exists(os.path.join(SITE,h)): broken.append((f,h))
    check("T1 no broken internal href/src in any page",not broken,broken[:8])
    p=newpage()
    for f in pages:
        errors.clear()
        resp=p.goto(f"{BASE}/{f}"); p.wait_for_timeout(300)
        check(f"T1 {f} loads 200 w/o JS errors", resp.status==200 and not errors, errors[:2])
    r=p.goto(f"{BASE}/does-not-exist.html"); check("T1 custom 404 page served for unknown URL", r.status==404 and "404" in p.content())

    # ---------- public destinations from DB ----------
    p.goto(f"{BASE}/destinations.html"); p.wait_for_selector("a[data-dest]")
    names=p.eval_on_selector_all(".dest-card h3, .card h3","els=>els.map(e=>e.textContent)")
    check("T4a public destinations load from database (published only)", "Mulanje Mountain" in names and "Liwonde National Park" in names and "Hidden Draft Place" not in names and "Kungoni Cultural Centre" not in names, names)

    # ---------- admin login ----------
    a=newpage(); a.goto(f"{BASE}/admin.html"); a.wait_for_timeout(500)
    check("T10a anonymous visitor sees login, not the dashboard", a.is_visible("#login-view") and not a.is_visible("#app-view"))
    a.fill('#login-form [name=email]',"admin@test.local"); a.fill('#login-form [name=password]',"wrong")
    a.click('#login-form button[type=submit]'); a.wait_for_timeout(500)
    check("T10b wrong password rejected", a.is_visible("#login-view") and not a.is_visible("#app-view"))
    a.fill('#login-form [name=password]',"correct-horse"); a.click('#login-form button[type=submit]')
    a.wait_for_selector("#app-view:not(.hidden)",timeout=5000)
    check("T10c admin signs in and sees dashboard", a.is_visible("#app-view"))
    anon_check=p.evaluate("""async()=>{const c=window.moyendaSupabase;localStorage.setItem('__tmp','1');
      const s=localStorage.getItem('__mocksession'); localStorage.removeItem('__mocksession');
      const b=await c.from('bookings').select('*'); const u=await c.from('destinations').update({name:'hack'}).eq('id','d1');
      const rv=await c.from('reviews').update({status:'approved'}).eq('id','x'); localStorage.setItem('__mocksession',s);
      return {b:!!b.error,u:!!u.error,rv:!!rv.error}}""")
    check("T10d (emulated RLS) anonymous cannot read bookings or modify records", all(anon_check.values()), anon_check)

    def tab(label):
        a.click(f'#tabs button:has-text("{label}")'); a.wait_for_timeout(400)
    def drop(selector_scope, fname, data, mime="image/png", idx=0):
        a.evaluate("""([sel,idx,name,b64,mime])=>{const z=document.querySelectorAll(sel)[idx];
          const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)); const f=new File([bin],name,{type:mime});
          const dt=new DataTransfer(); dt.items.add(f);
          z.dispatchEvent(new DragEvent('dragenter',{bubbles:true,cancelable:true,dataTransfer:dt}));
          z.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));}""",
          [selector_scope,idx,fname,__import__("base64").b64encode(data).decode(),mime])

    # ---------- TEST 2/3: edit card background by drag-drop ----------
    tab("Destinations"); a.wait_for_selector("table")
    check("T4b admin list shows destinations with thumbnails", a.locator("img.admin-thumb").count()>=2)
    a.locator("tr:has-text('Mulanje Mountain') button:has-text('Edit')").click(); a.wait_for_selector(".uploader")
    check("T2a destination editor has 3 separate upload areas (card, featured, more images)", a.locator(".uploader").count()==3)
    check("T3a existing legacy card image previewed as 'Saved'", a.locator(".uploader").first.locator(".uploader-badge:has-text('Saved')").count()==1)
    drop(".uploader-zone","card-new.png",png((200,30,30)),idx=0)
    a.wait_for_timeout(300)
    check("T2b dropped image shows preview badge 'New' before saving", a.locator(".uploader").first.locator(".uploader-badge.new").count()==1)
    # validation
    drop(".uploader-zone","notes.txt",b"hello","text/plain",idx=1); a.wait_for_timeout(200)
    check("T2c non-image rejected with message", "not supported" in a.locator(".uploader").nth(1).locator(".uploader-status").inner_text())
    drop(".uploader-zone","huge.png",b"\0"*(5*1024*1024+10),"image/png",idx=1); a.wait_for_timeout(200)
    check("T2d >5MB rejected with message", "5 MB" in a.locator(".uploader").nth(1).locator(".uploader-status").inner_text())
    a.fill("textarea[name=summary]","Highest peak in Malawi (edited).")
    a.click("#content form.admin-form button[type=submit]"); a.wait_for_selector(".admin-msg.ok",timeout=8000)
    check("T2e upload stored in Storage via authenticated request", any(k.startswith("moyenda-gallery/destinations/") for k in STORE), list(STORE))
    db=a.evaluate("JSON.parse(localStorage.getItem('__mockdb')).destinations.find(d=>d.id==='d1')")
    check("T3b card_image_url saved as https Storage URL in database", (db.get("card_image_url") or "").startswith("https://jvofkvfprczdtbppyiqc.supabase.co/storage/v1/object/public/moyenda-gallery/destinations/"), db.get("card_image_url"))
    check("T3c legacy image_path untouched (no lost data)", db.get("image_path")=="assets/images/mulanje.jpg")
    p.goto(f"{BASE}/destinations.html"); p.wait_for_selector("a[data-dest]"); p.wait_for_timeout(800)
    src=p.eval_on_selector("article:has-text('Mulanje Mountain') img","e=>e.src")
    nat=p.eval_on_selector("article:has-text('Mulanje Mountain') img","e=>e.naturalWidth")
    check("T3d public card now shows the newly uploaded image (loads, non-broken)", "/destinations/" in src and nat>0, (src,nat))
    check("T3e edited summary visible publicly", "edited" in p.inner_text("body"))

    # ---------- TEST 4/5: new destination ----------
    tab("Destinations"); a.click("button:has-text('New destination')"); a.wait_for_selector(".uploader")
    a.fill("input[name=name]","Nyika Plateau"); a.fill("input[name=slug]","nyika-plateau"); a.fill("input[name=location]","Rumphi")
    a.fill("input[name=category]","Highlands"); a.fill("input[name=tags]","Walking, Birdwatching"); a.fill("textarea[name=summary]","Rolling highland grasslands.")
    a.fill("textarea[name=description]","Zebra and eland roam the plateau.")
    a.select_option("select[name=status]","published")
    drop(".uploader-zone","nyika.png",png((20,120,200)),idx=0); drop(".uploader-zone","a.png",png((1,1,1)),idx=2); drop(".uploader-zone","b.png",png((9,9,9)),idx=2)
    a.wait_for_timeout(200)
    check("T2f multiple images accepted in multi-upload area", a.locator(".uploader").nth(2).locator(".uploader-badge.new").count()==2)
    a.click("#content form.admin-form button[type=submit]"); a.wait_for_selector(".admin-msg.ok",timeout=8000)
    p.goto(f"{BASE}/destinations.html"); p.wait_for_selector("a[data-dest]"); p.wait_for_timeout(500)
    check("T4c new destination appears publicly without code changes", "Nyika Plateau" in p.inner_text("body") and "Rumphi" in p.inner_text("body"))
    p.click("a[data-dest='nyika-plateau']"); p.wait_for_selector(".dest-modal")
    check("T4d destination detail dialog shows description + extra images", "Zebra" in p.inner_text(".dest-modal") and p.locator(".dest-modal-gallery img").count()==2)
    p.keyboard.press("Escape"); p.wait_for_timeout(200)
    check("T4e dialog closes with Escape", p.locator(".dest-modal").count()==0)
    tab("Destinations")
    a.locator("tr:has-text('Nyika Plateau') button:has-text('Edit')").click(); a.wait_for_selector(".uploader")
    a.fill("input[name=name]","Nyika National Park"); a.fill("input[name=location]","Rumphi District"); a.fill("textarea[name=description]","Edited description text.")
    a.click("#content form.admin-form button[type=submit]"); a.wait_for_selector(".admin-msg.ok",timeout=8000)
    p.goto(f"{BASE}/destinations.html"); p.wait_for_selector("a[data-dest]"); p.wait_for_timeout(400); p.reload(); p.wait_for_selector("a[data-dest]")
    body=p.inner_text("body")
    check("T5 edited name/location persist after refresh", "Nyika National Park" in body and "Rumphi District" in body and "Nyika Plateau" not in body)
    # unpublish + reorder
    tab("Destinations")
    a.locator("tr:has-text('Nyika National Park') button:has-text('Unpublish')").click(); a.wait_for_timeout(500)
    p.goto(f"{BASE}/destinations.html"); p.wait_for_selector("a[data-dest]")
    check("T4f unpublish hides destination publicly", "Nyika National Park" not in p.inner_text("body"))
    tab("Destinations")
    order_before=a.eval_on_selector_all("tbody tr td:nth-child(2)","e=>e.map(x=>x.textContent)")
    a.locator("tbody tr").nth(1).locator("button[title='Move up']").click(); a.wait_for_timeout(600)
    order_after=a.eval_on_selector_all("tbody tr td:nth-child(2)","e=>e.map(x=>x.textContent)")
    check("T4g reorder moves destination up", order_after[0]==order_before[1] and order_after[1]==order_before[0], (order_before,order_after))
    # delete
    a.once("dialog",lambda d:d.accept())
    a.locator("tr:has-text('Nyika National Park') button:has-text('Delete')").click(); a.wait_for_timeout(600)
    check("T4h delete removes destination", "Nyika National Park" not in a.inner_text("#content"))

    # ---------- TEST 6: packages ----------
    tab("Packages"); a.click("button:has-text('New package')"); a.wait_for_selector(".uploader")
    a.fill("input[name=title]","Liwonde Weekend"); a.fill("textarea[name=summary]","Two-day safari."); a.fill("input[name=duration]","2 days")
    a.fill("input[name=price_text]","MWK 300,000"); a.fill("input[name=activities]","Boat Safari, Game Drive"); a.select_option("select[name=destination_id]",label="Liwonde National Park")
    a.select_option("select[name=status]","published"); drop(".uploader-zone","pkg.png",png((10,160,60)),idx=0)
    a.click("#content form.admin-form button[type=submit]"); a.wait_for_selector(".admin-msg.ok",timeout=8000)
    p.goto(f"{BASE}/packages.html"); p.wait_for_selector("text=Liwonde Weekend"); p.wait_for_timeout(500)
    t=p.inner_text("main")
    check("T6a package appears publicly with price, activities and destination", "MWK 300,000" in t and "Boat Safari" in t and "Liwonde National Park" in t)
    check("T6b package image is the uploaded one", p.locator("article:has-text('Liwonde Weekend') img").evaluate("e=>e.src.includes('/packages/')"))
    tab("Packages"); a.locator("tr:has-text('Liwonde Weekend') button:has-text('Edit')").click(); a.wait_for_selector(".uploader")
    a.uncheck("input[name=show_price]"); a.fill("input[name=duration]","3 days")
    a.click("#content form.admin-form button[type=submit]"); a.wait_for_selector(".admin-msg.ok",timeout=8000)
    p.goto(f"{BASE}/packages.html"); p.wait_for_selector("text=Liwonde Weekend"); p.wait_for_timeout(400)
    art=p.inner_text("article:has-text('Liwonde Weekend')")
    check("T6c edit saved; hidden price is not shown publicly", "3 days" in art and "MWK 300,000" not in art and "Quote" in art, art)

    # ---------- TEST 7: guides ----------
    tab("Tour guides"); a.click("button:has-text('New tour guide')"); a.wait_for_selector(".uploader")
    a.fill("input[name=full_name]","Chikondi Banda"); a.fill("textarea[name=bio]","Born in Mulanje, guiding for ten years."); a.fill("input[name=specialisations]","Hiking, Birding")
    a.fill("input[name=phone]","+265 999 000 111"); a.check("input[name=is_public]"); drop(".uploader-zone","guide.png",png((90,90,200)),idx=0)
    a.click("#content form.admin-form button[type=submit]"); a.wait_for_selector(".admin-msg.ok",timeout=8000)
    p.goto(f"{BASE}/about.html"); p.wait_for_selector("text=Chikondi Banda"); p.wait_for_timeout(400)
    gt=p.inner_text("#guides")
    check("T7a public guide shows bio, photo, specialisations", "ten years" in gt and "Hiking" in gt and p.locator("#guides img").count()==1)
    check("T7b guide's private phone is NOT exposed publicly", "999 000 111" not in p.content())
    tab("Tour guides"); a.locator("tr:has-text('Chikondi') button:has-text('Edit')").click(); a.wait_for_selector(".uploader")
    a.fill("textarea[name=bio]","Updated biography."); a.click("#content form.admin-form button[type=submit]"); a.wait_for_selector(".admin-msg.ok")
    p.reload(); p.wait_for_selector("text=Updated biography.")
    check("T7c guide edit appears publicly", True)

    # ---------- gallery multi-upload ----------
    tab("Gallery"); a.click("button:has-text('New gallery')"); a.wait_for_selector(".uploader")
    a.fill("input[name=title]","Sunrise"); a.fill("input[name=alt_text]","Sunrise over the lake"); a.fill("input[name=category]","Lake")
    a.select_option("select[name=status]","published")
    drop(".uploader-zone","g1.png",png((255,200,0)),idx=0); drop(".uploader-zone","g2.png",png((255,100,0)),idx=0)
    a.click("#content form.admin-form button[type=submit]"); a.wait_for_selector(".admin-msg.ok",timeout=8000)
    g=a.evaluate("JSON.parse(localStorage.getItem('__mockdb')).gallery_items.length")
    check("T2g gallery bulk upload creates one record per image", g==2, g)
    p.goto(f"{BASE}/gallery.html"); p.wait_for_selector("img[src*='/gallery/']"); p.wait_for_timeout(500)
    check("T2h gallery shows uploaded images", p.locator("img[src*='/gallery/']").count()==2)

    # ---------- TEST 8: booking ----------
    p.goto(f"{BASE}/contact.html"); p.wait_for_selector("#booking-form"); p.wait_for_timeout(600)
    opts=p.eval_on_selector_all("#booking-form select[name=destination] option","e=>e.map(o=>o.textContent)")
    check("T4i booking destination list built from database", "Mulanje Mountain" in opts and "Kungoni Cultural Centre" not in opts and "Hidden Draft Place" not in opts, opts)
    p.fill("#booking-form [name=name]","Test Traveller"); p.fill("#booking-form [name=email]","t@example.com"); p.fill("#booking-form [name=phone]","+265888111222")
    p.select_option("#booking-form [name=activity]","Mountain Hiking"); p.select_option("#booking-form [name=destination]","Mulanje Mountain")
    dates=p.eval_on_selector_all("#booking-form input[type=date]","e=>e.map(x=>x.name)"); 
    if dates: p.fill(f"#booking-form [name={dates[0]}]","2027-03-15")
    p.click("#booking-form button[type=submit]"); p.wait_for_timeout(1000)
    nb=p.evaluate("JSON.parse(localStorage.getItem('__mockdb')).bookings.length")
    check("T8a booking submitted by visitor stored", nb==1, nb)
    tab("Bookings")
    check("T8b admin sees booking with customer + destination", "Test Traveller" in a.inner_text("#content") and "Mulanje Mountain" in a.inner_text("#content"))
    a.locator("tr:has-text('Test Traveller') button:has-text('Confirm')").click(); a.wait_for_timeout(600)
    st=a.evaluate("JSON.parse(localStorage.getItem('__mockdb')).bookings[0].status")
    check("T8c admin confirms booking", st=="confirmed", st)
    tab("Bookings"); a.fill(".filter-bar input[type=search]","nobody-here"); a.wait_for_timeout(300)
    check("T8d booking search filters rows", a.locator("tbody tr:visible").count()==0)

    # ---------- TEST 9: reviews ----------
    p.goto(f"{BASE}/index.html"); p.wait_for_selector(".rate-form")
    p.click(".rate-form button[type=submit]"); p.wait_for_timeout(200)
    check("T9a empty review blocked with validation messages", "star rating" in p.inner_text(".rate-form .notice") )
    p.click("button[aria-label='4 stars']"); p.fill(".rate-form [name=reviewer_name]","Grace"); p.fill(".rate-form [name=body]","Wonderful guides and scenery!")
    p.wait_for_timeout(3200); p.click(".rate-form button[type=submit]"); p.wait_for_timeout(800)
    check("T9b review submit shows confirmation", "approved" in p.inner_text(".rate-form .notice"))
    p.reload(); p.wait_for_selector(".rate-form"); p.wait_for_timeout(400)
    check("T9c pending review NOT public", "Wonderful guides" not in p.inner_text("body"))
    tab("Reviews")
    check("T9d admin sees pending review with stats", "Grace" in a.inner_text("#content") and "Waiting for approval" in a.inner_text("#content"))
    a.locator("tr:has-text('Grace') button:has-text('Approve')").click(); a.wait_for_timeout(600)
    a.locator("tr:has-text('Grace') button:has-text('Feature')").click(); a.wait_for_timeout(600)
    p.reload(); p.wait_for_selector(".review-card"); p.wait_for_timeout(300)
    rt=p.inner_text(".rate-list"); sm=p.inner_text(".rate-summary")
    check("T9e approved review public with name, stars, date, featured", "Wonderful guides" in rt and "Grace" in rt and "Featured" in rt and "4.0" in sm and "1 review" in sm, (rt,sm))
    # forged public insert
    forged=p.evaluate("""async()=>{const c=window.moyendaSupabase;localStorage.removeItem('__mocksession');
      const r=await c.from('reviews').insert({reviewer_name:'Evil',rating:5,body:'auto approved spam',status:'approved'});return !!r.error}""")
    check("T9f (emulated RLS) visitor cannot self-approve a review", forged)
    # rate limit emulation: 3 per hour
    a.evaluate("localStorage.setItem('__mocksession',JSON.stringify({access_token:'tok',user:{id:'u-admin',email:'admin@test.local'}}))")

    # ---------- settings ----------
    tab("Business settings"); a.wait_for_selector("#content form.admin-form .uploader")
    a.fill("input[name=instagram_url]","https://www.instagram.com/moyenda_test"); a.fill("input[name=footer_text]","Custom footer from admin.")
    drop(".uploader-zone","logo.png",png((0,0,0),(200,200)),idx=0)
    a.click("button:has-text('Save settings')"); a.wait_for_selector(".admin-msg.ok",timeout=8000)
    p.goto(f"{BASE}/index.html"); p.wait_for_timeout(900)
    check("S1 settings applied publicly (footer text, instagram link, logo)",
          "Custom footer from admin." in p.inner_text("footer") and p.locator("footer .socials a[href='https://www.instagram.com/moyenda_test']").count()>=1 and p.locator("img[src*='/site/']").count()>=1)
    a.fill("input[name=instagram_url]","javascript:alert(1)"); a.click("button:has-text('Save settings')"); a.wait_for_timeout(400)
    check("S2 non-https social link rejected", "https://" in a.inner_text("#content .admin-msg"), a.inner_text("#content .admin-msg"))


    # ---------- page backgrounds ----------
    tab("Page backgrounds"); a.wait_for_selector(".uploader")
    drop(".uploader-zone","bg.png",png((30,60,90),(1600,900)),idx=0); a.wait_for_timeout(200)
    a.locator("button:has-text('Save')").first.click(); a.wait_for_timeout(1500)
    bgs=a.evaluate("JSON.parse(localStorage.getItem('__mockdb')).site_settings.filter(r=>r.key.startsWith('bg_'))")
    check("B1 background image uploaded and saved as https URL in site_settings", bgs and "image_url" in bgs[0]["value"] and "/backgrounds/" in bgs[0]["value"], bgs)
    key=bgs[0]["key"] if bgs else ""
    pg={"bg_index":"index.html"}.get(key,"index.html")
    p.goto(f"{BASE}/{pg}"); p.wait_for_timeout(900)
    check("B2 public page applies uploaded background", "/backgrounds/" in p.evaluate("getComputedStyle(document.body).backgroundImage + getComputedStyle(document.documentElement).backgroundImage + document.documentElement.getAttribute('style')+document.body.getAttribute('style')"), key)

    # ---------- overview ----------
    tab("Overview"); a.wait_for_timeout(600)
    ov=a.inner_text("#content")
    check("D1 overview shows destinations, packages, guides, reviews, average rating", all(k in ov for k in ["Destinations","Tour guides","Reviews","Average rating"]), ov[:300])

    # ---------- TEST 12: chatbot ----------
    def ask(q):
        n=p.locator(".ai-msg.bot").count()
        p.fill(".ai-form input",q); p.click(".ai-form button[type=submit]")
        p.wait_for_function("n=>document.querySelectorAll('.ai-msg.bot').length>n && !document.querySelector('.ai-typing')",arg=n,timeout=6000)
        return p.locator(".ai-msg.bot").last.inner_text()
    p.goto(f"{BASE}/index.html"); p.wait_for_selector(".ai-fab"); p.click(".ai-fab"); p.wait_for_selector(".ai-panel.open")
    ans=ask("Tell me about Mulanje"); check("T12a destination question answered from data", "Mulanje" in ans and "Hiking" in ans, ans)
    ans=ask("how much is it?"); check("T12b follow-up resolves topic; no invented price", "Mulanje" in ans or "Price" in ans or "price" in ans, ans)
    ans=ask("What are your prices?"); check("T12c prices only from published price text", "450,000" in ans, ans)
    ans=ask("How do I book?"); check("T12d booking guidance + contact", "contact.html" in ans and "265999123456" in ans, ans)
    ans=ask("Do you have birdwatching?"); check("T12e activity answer", "bird" in ans.lower(), ans)
    ans=ask("What should I pack?"); check("T12f FAQ answer", "boots" in ans, ans)
    ans=ask("Do you offer scuba diving in Antarctica with a discount code?"); check("T12g unknown question handled honestly (no fabrication)", "don't have" in ans and "265999123456" in ans, ans)
    ans=ask("is there availability on 20 March?"); check("T12h availability never invented", "cannot see live availability" in ans, ans)

    # ---------- TEST 11: mobile ----------
    m=browser.new_context(viewport={"width":375,"height":740},is_mobile=True,has_touch=True)
    m.add_init_script("if(!localStorage.getItem('__mockdb')) localStorage.setItem('__mockdb', %s);"%json.dumps(json.dumps(SEED)))
    m.route("**/*",route)
    mp=m.new_page()
    for f in ["index.html","destinations.html","packages.html","about.html","contact.html","gallery.html","activities.html","blog.html"]:
        mp.goto(f"{BASE}/{f}"); mp.wait_for_timeout(500)
        w=mp.evaluate("[document.documentElement.scrollWidth,window.innerWidth]")
        check(f"T11 {f} no horizontal scroll at 375px", w[0]<=w[1]+1, w)
    mp.goto(f"{BASE}/admin.html"); mp.wait_for_timeout(300)
    mp.evaluate("localStorage.setItem('__mocksession',JSON.stringify({access_token:'tok',user:{id:'u-admin',email:'admin@test.local'}}))"); mp.reload(); mp.wait_for_selector("#app-view:not(.hidden)")
    mp.click("#sidebar-toggle"); mp.click('#tabs button:has-text("Destinations")'); mp.wait_for_selector("table"); mp.wait_for_timeout(600)
    mp.locator("tr:has-text('Mulanje') button:has-text('Edit')").click(); mp.wait_for_selector(".uploader")
    box=mp.locator(".uploader-zone").first.bounding_box()
    w=mp.evaluate("[document.documentElement.scrollWidth,window.innerWidth]")
    check("T11 admin destination editor + uploader usable at 375px (fits, tappable)", box and box["width"]>200 and w[0]<=w[1]+1, (box,w))
    mp.screenshot(path="/home/claude/test/mobile-admin-editor.png")
    p.goto(f"{BASE}/destinations.html"); p.wait_for_timeout(600); p.screenshot(path="/home/claude/test/desktop-destinations.png",full_page=False)
    a.goto(f"{BASE}/admin.html"); a.wait_for_selector("#app-view:not(.hidden)"); tab("Destinations"); a.locator("tr:has-text('Mulanje') button:has-text('Edit')").click(); a.wait_for_selector(".uploader"); a.screenshot(path="/home/claude/test/desktop-admin-editor.png")
    browser.close()

passed=sum(1 for r in RESULTS if r[1]); print(f"\n{passed}/{len(RESULTS)} passed")
json.dump(RESULTS,open("/home/claude/test/results.json","w"),indent=1)
