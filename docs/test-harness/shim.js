/* TEST-ONLY stand-in for supabase-js (no network in this sandbox). Emulates the PostgREST calls the site uses,
   backed by localStorage, plus a few RLS-like rules so permission behaviour can be exercised. */
(function(){
  var URL_BASE="https://jvofkvfprczdtbppyiqc.supabase.co";
  function load(){ try{return JSON.parse(localStorage.getItem("__mockdb")||"{}");}catch(e){return {};} }
  function save(d){ localStorage.setItem("__mockdb",JSON.stringify(d)); }
  function sess(){ try{return JSON.parse(localStorage.getItem("__mocksession")||"null");}catch(e){return null;} }
  var ADMIN_ONLY=["bookings","customer_inquiries","tour_guides","admin_users","payments","expenses","customers"];
  var PUBLIC_PUBLISHED=["destinations","packages","activities","accommodation","gallery_items","blog_posts"];
  var DEFAULTS={destinations:{status:"draft",sort_order:0,featured:false,tags:[],gallery_urls:[]},packages:{status:"draft",sort_order:0,show_price:true,activities:[]},
    tour_guides:{status:"available",is_public:false,sort_order:0,specialisations:[],languages:[]},gallery_items:{status:"draft",sort_order:0},
    reviews:{status:"pending",featured:false},bookings:{status:"requested"},customer_inquiries:{status:"new"},activities:{status:"draft",sort_order:0},accommodation:{status:"draft",sort_order:0}};
  function uid(){return "id-"+Math.random().toString(36).slice(2,10)+Date.now().toString(36);}
  function Q(t){this.t=t;this.f=[];this.o=null;this.l=null;this.op="select";this.p=null;this.one=null;this.cnt=false;this.head=false;}
  Q.prototype={
    select:function(c,opts){ if(opts&&opts.count)this.cnt=true; if(opts&&opts.head)this.head=true; return this;},
    eq:function(c,v){this.f.push(function(r){return r[c]===v;});return this;},
    neq:function(c,v){this.f.push(function(r){return r[c]!==v;});return this;},
    gte:function(c,v){this.f.push(function(r){return r[c]>=v;});return this;},
    in:function(c,v){this.f.push(function(r){return v.indexOf(r[c])>-1;});return this;},
    order:function(c,o){this.o=(this.o||[]).concat([[c,!(o&&o.ascending===false)]]);return this;},
    limit:function(n){this.l=n;return this;}, range:function(a,b){this.l=b+1;this.skip=a;return this;},
    maybeSingle:function(){this.one="maybe";return this;}, single:function(){this.one="single";return this;},
    insert:function(p){this.op="insert";this.p=p;return this;}, update:function(p){this.op="update";this.p=p;return this;},
    upsert:function(p,o){this.op="upsert";this.p=p;this.oc=o&&o.onConflict;return this;}, delete:function(){this.op="delete";return this;},
    then:function(a,b){return Promise.resolve().then(this.run.bind(this)).then(a,b);},
    run:function(){
      var db=load(), s=sess(), isAdmin=!!s, t=this.t, self=this;
      var rows=(db[t]||[]);
      if(t==="public_tour_guides"){ rows=(db.tour_guides||[]).filter(function(r){return r.is_public&&r.status!=="inactive";}).map(function(r){var x=Object.assign({},r);x.availability=r.status;delete x.phone;delete x.email;return x;}); }
      var perm="permission denied for table "+t;
      if(!isAdmin){
        if(this.op==="update"||this.op==="delete"||this.op==="upsert") return {data:null,error:{message:"new row violates row-level security policy for table \""+t+"\""}};
        if(this.op==="select"&&ADMIN_ONLY.indexOf(t)>-1) return {data:null,error:{message:perm}};
        if(this.op==="insert"&&["tour_guides","destinations","packages","gallery_items","admin_users","site_settings"].indexOf(t)>-1) return {data:null,error:{message:"new row violates row-level security policy for table \""+t+"\""}};
      }
      if(this.op==="select"){
        if(!isAdmin){
          if(PUBLIC_PUBLISHED.indexOf(t)>-1) rows=rows.filter(function(r){return r.status==="published";});
          if(t==="reviews") rows=rows.filter(function(r){return r.status==="approved";});
        }
        rows=rows.filter(function(r){return self.f.every(function(fn){return fn(r);});});
        if(this.o) rows=rows.slice().sort(function(a,b){for(var i=0;i<self.o.length;i++){var c=self.o[i][0],asc=self.o[i][1],x=a[c],y=b[c];if(x===y)continue;if(x==null)return 1;if(y==null)return -1;var r=x<y?-1:1;return asc?r:-r;}return 0;});
        var total=rows.length; if(this.skip) rows=rows.slice(this.skip); if(this.l) rows=rows.slice(0,this.l-(this.skip||0));
        if(this.head) return {data:null,count:total,error:null};
        if(this.one) return {data:rows[0]||null,error:null};
        return {data:rows,count:total,error:null};
      }
      db[t]=db[t]||[];
      if(this.op==="insert"||this.op==="upsert"){
        var list=Array.isArray(this.p)?this.p:[this.p], out=[];
        for(var i=0;i<list.length;i++){
          var r=Object.assign({id:uid(),created_at:new Date().toISOString()},DEFAULTS[t]||{},list[i]);
          if(this.op==="upsert"&&this.oc){ var k=this.oc, ex=db[t].filter(function(x){return x[k]===r[k];})[0]; if(ex){Object.assign(ex,list[i]);out.push(ex);continue;} }
          if(!isAdmin&&t==="reviews"){
            var bad=r.status!=="pending"||r.featured||r.booking_id||!(r.rating>=1&&r.rating<=5)||!r.reviewer_name||r.reviewer_name.trim().length<2||!r.body||r.body.trim().length<5||r.body.length>2000;
            if(bad) return {data:null,error:{message:"new row violates row-level security policy for table \"reviews\""}};
            var hits=JSON.parse(localStorage.getItem("__rl")||"0"); if(hits>=3) return {data:null,error:{message:"Too many reviews submitted. Please try again later."}}; localStorage.setItem("__rl",String(hits+1));
          }
          if(t==="destinations"&&r.card_image_url&&!/^https:\/\/[^ ]+$/.test(r.card_image_url)) return {data:null,error:{message:"violates check constraint destinations_card_image_url_https"}};
          db[t].push(r); out.push(r);
        }
        save(db); return {data:this.one?out[0]:out,error:null};
      }
      if(this.op==="update"||this.op==="delete"){
        var hit=[]; db[t]=db[t].filter(function(r){ if(self.f.every(function(fn){return fn(r);})){hit.push(r); if(self.op==="delete")return false; Object.assign(r,self.p);} return true;});
        save(db); return {data:hit,error:null};
      }
    },
  };
  var listeners=[];
  var client={
    from:function(t){return new Q(t);},
    rpc:function(n,a){return Promise.resolve().then(function(){
      var db=load();
      if(n==="review_stats"){var ap=(db.reviews||[]).filter(function(r){return r.status==="approved";});return {data:[{total:ap.length,average:ap.length?Math.round(ap.reduce(function(t,r){return t+r.rating;},0)/ap.length*10)/10:0}],error:null};}
      if(n==="search_faq"){var q=(a.p_query||"").toLowerCase();var m=(db.faq_entries||[]).filter(function(f){return f.status==="approved"&&q.split(" ").some(function(w){return w.length>3&&(f.question+" "+f.answer).toLowerCase().indexOf(w)>-1;});});return {data:m.slice(0,1),error:null};}
      return {data:null,error:null};});},
    auth:{
      getSession:function(){var s=sess();return Promise.resolve({data:{session:s},error:null});},
      signInWithPassword:function(c){return Promise.resolve().then(function(){ if(c.email==="admin@test.local"&&c.password==="correct-horse"){var s={access_token:"tok",user:{id:"u-admin",email:c.email}};localStorage.setItem("__mocksession",JSON.stringify(s));setTimeout(function(){listeners.forEach(function(f){f("SIGNED_IN",s);});},0);return {data:{session:s},error:null};} return {data:null,error:{message:"Invalid login credentials"}};});},
      signOut:function(){localStorage.removeItem("__mocksession");return Promise.resolve({error:null});},
      onAuthStateChange:function(f){listeners.push(f);return {data:{subscription:{unsubscribe:function(){}}}};}
    },
    storage:{from:function(b){return {
      getPublicUrl:function(p){return {data:{publicUrl:URL_BASE+"/storage/v1/object/public/"+b+"/"+p}};},
      upload:function(){return Promise.resolve({data:null,error:{message:"use XHR"}});},
      remove:function(paths){return Promise.resolve({data:paths,error:null});}};}}
  };
  window.supabase={createClient:function(){return client;}};
})();
