import com.google.gson.*;
import com.sun.net.httpserver.*;
import java.net.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;
import static java.nio.charset.StandardCharsets.UTF_8;

public class Server {
    static final Gson json=new Gson();
    static final Map<String,Space> sessions=new LinkedHashMap<>();
    static final Semaphore work=new Semaphore(6);
    static Models models;
    static Index seed;
    static byte[] page;
    static final Map<String,String> assets=Map.of(
        "GET /question-bank.js","question-bank.js",
        "GET /studio.js","studio.js","GET /studio.css","studio.css","GET /accounts.js","accounts.js",
        "GET /pdf.min.mjs","build/pdf.min.mjs","GET /pdf.worker.min.mjs","build/pdf.worker.min.mjs");
    static final String url=System.getenv().getOrDefault("SUPABASE_URL","");
    static final String key=System.getenv().getOrDefault("SUPABASE_PUBLISHABLE_KEY","");
    static final Map<String,String> firebase=Map.of(
        "apiKey",System.getenv().getOrDefault("FIREBASE_API_KEY",""),
        "authDomain",System.getenv().getOrDefault("FIREBASE_AUTH_DOMAIN",""),
        "projectId",System.getenv().getOrDefault("FIREBASE_PROJECT_ID",""),
        "appId",System.getenv().getOrDefault("FIREBASE_APP_ID",""));

    static void check(boolean ok,String msg) {
        if(!ok) throw new IllegalArgumentException(msg);
    }
    static synchronized Space space(String token) {
        check(token!=null && token.matches("[a-f0-9-]{36}"),"Missing session");
        long now=System.currentTimeMillis();
        sessions.values().removeIf(s->now-s.last>1800000);
        if(sessions.size()>=100 && !sessions.containsKey(token)) throw new IllegalStateException();
        Space s=sessions.computeIfAbsent(token,k->new Space());
        s.last=now;
        return s;
    }
    static String field(JsonObject body,String key,int limit) {
        check(body.has(key) && body.get(key).isJsonPrimitive(),"Missing "+key);
        String value=body.get(key).getAsString().strip();
        check(!value.isBlank() && value.length()<=limit,"Invalid "+key+" (max "+limit+" characters)");
        return value;
    }
    static double[] valid(double[] v) {
        check(v!=null && v.length==16 && Arrays.stream(v).allMatch(x->Math.abs(x)<=1e6),"Expected 16 finite values");
        return v;
    }

    static class Space {
        volatile long last;
        Index demo=seed, docs=new Index(List.of());
        int next=Collections.max(seed.items.keySet())+1, serial=1, calls;
        long window;
        final Map<Integer,String> titles=new HashMap<>();
        synchronized Object route(String route,Map<String,String> p,JsonObject body) throws Exception {
            if(last-window>=60000) {window=last;calls=0;}
            check(++calls<=100,"Request limit reached. Retry in a minute.");
            if(route.startsWith("DELETE /delete/") || route.startsWith("DELETE /doc/delete/")) {
                boolean doc=route.contains("/doc/");
                int id=Integer.parseInt(route.substring(route.lastIndexOf('/')+1));
                var data=new ArrayList<>((doc?docs:demo).items.values());
                boolean ok=data.removeIf(i->i.id()==id);
                if(doc) {docs=new Index(data); titles.remove(id);} else demo=new Index(data);
                return Map.of("ok",ok);
            }
            int dims=docs.items.isEmpty()?0:docs.items.values().iterator().next().embedding().length;
            switch(route) {
                case "GET /items": return demo.items.values();
                case "GET /stats": return Map.of("count",demo.items.size(),"dims",16,"algorithms",Index.algorithms,"metrics",Index.metrics);
                case "GET /hnsw-info": return demo.info();
                case "GET /status": return Map.of("demoCount",demo.items.size(),"demoDims",16,"docCount",titles.size(),
                    "docDims",dims,"embedModel",Models.name,"genModel",Models.chat,"ollamaAvailable",Models.ollama!=null,
                    "url",url,"key",key,"firebase",firebase);
                case "POST /dataset/reset": {
                    demo=seed;
                    return Map.of("count",demo.items.size());
                }
                case "POST /dataset/import": {
                    // Validate the entire file before swapping the session index.
                    check(body.has("items") && body.get("items").isJsonArray(),"Expected an items array");
                    var rows=body.getAsJsonArray("items");
                    check(rows.size()>0 && rows.size()<=100,"Import 1–100 vectors");
                    var allowed=new HashSet<String>();
                    for(Item item:seed.items.values()) allowed.add(item.category());
                    var replacement=new ArrayList<Item>();
                    for(JsonElement row:rows) {
                        check(row.isJsonObject(),"Each row must be an object");
                        var obj=row.getAsJsonObject();
                        String category=field(obj,"category",32);
                        check(allowed.contains(category),"Unknown category: "+category);
                        check(obj.has("embedding") && obj.get("embedding").isJsonArray(),"Expected an embedding array");
                        for(var value:obj.getAsJsonArray("embedding"))
                            check(value.isJsonPrimitive() && value.getAsJsonPrimitive().isNumber(),"Embedding values must be numbers");
                        replacement.add(new Item(replacement.size()+1,field(obj,"metadata",200),category,
                            valid(json.fromJson(obj.get("embedding"),double[].class))));
                    }
                    demo=new Index(replacement);
                    next=Math.max(next,replacement.size()+1);
                    return Map.of("count",replacement.size());
                }
                case "POST /insert": {
                    check(demo.items.size()<100,"Demo limit is 100 vectors");
                    var items=new ArrayList<>(demo.items.values());
                    items.add(new Item(next,field(body,"metadata",200),field(body,"category",32),valid(json.fromJson(body.get("embedding"),double[].class))));
                    demo=new Index(items);
                    return Map.of("id",next++);
                }
                case "GET /search","GET /benchmark": {
                    double[] q=valid(Arrays.stream(p.getOrDefault("v","").split(",",-1)).mapToDouble(Double::parseDouble).toArray());
                    int k=Integer.parseInt(p.getOrDefault("k","5"));
                    String metric=p.getOrDefault("metric","cosine"),algo=p.getOrDefault("algo","hnsw");
                    check(k>0 && k<=100 && Index.metrics.contains(metric) && Index.algorithms.contains(algo),"Invalid search settings");
                    var times=new HashMap<String,Object>();
                    times.put("itemCount",demo.items.size());
                    boolean bench=route.endsWith("benchmark");
                    var report=new LinkedHashMap<String,Object>();
                    var truth=new HashSet<Integer>();
                    for(String a:bench?Index.algorithms:List.of(algo)) {
                        long start=System.nanoTime();
                        var hits=demo.search(q,k,metric,a);
                        long us=(System.nanoTime()-start)/1000;
                        if(!bench) return Map.of("results",hits,"algo",a,"metric",metric,"latencyUs",us);
                        if(a.equals("bruteforce")) for(Hit hit:hits) truth.add(hit.id());
                        long matched=hits.stream().filter(h->truth.contains(h.id())).count();
                        long[] samples=new long[15];
                        for(int i=0;i<samples.length;i++) {
                            long t=System.nanoTime();
                            demo.search(q,k,metric,a);
                            samples[i]=System.nanoTime()-t;
                        }
                        Arrays.sort(samples);
                        times.put(a+"Us",samples[7]/1000.0);
                        report.put(a,Map.of("medianUs",samples[7]/1000.0,"maxUs",samples[14]/1000.0,
                            "recall",truth.isEmpty()?0:matched/(double)truth.size(),"samples",samples.length));
                    }
                    times.put("report",report);
                    return times;
                }
                case "GET /doc/list": return docs.items.values().stream().map(i->Map.of("id",i.id(),"title",titles.get(i.id()),
                    "preview",i.metadata(),"words",i.metadata().split("\\s+").length)).toList();
                case "POST /doc/insert": {
                    field(body,"text",12000);
                    String text=body.get("text").getAsString(),title=field(body,"title",120);
                    check(text.length()<=12000,"Maximum 12,000 characters");
                    var parts=new ArrayList<String>();
                    var labels=new ArrayList<String>();
                    String[] pages=text.split("\\f",-1);
                    check(pages.length<=64,"Choose up to 64 pages");
                    for(int pageNo=0;pageNo<pages.length;pageNo++) {
                        String label=pages.length==1?title:title+" · p. "+(pageNo+1);
                        check(label.length()<=120,"Use a shorter title");
                        for(String sentence:pages[pageNo].split("(?<=[.!?])\\s+|\\R+")) {
                            for(int i=0;i<sentence.length();i+=450) {
                                String chunk=sentence.substring(i,Math.min(i+450,sentence.length())).trim();
                                if(!chunk.isEmpty()) {parts.add(chunk);labels.add(label);}
                            }
                        }
                    }
                    check(!parts.isEmpty() && parts.size()+titles.size()<=64,"Use up to 64 passages per session");
                    var items=new ArrayList<>(docs.items.values());
                    var ids=new ArrayList<Integer>();
                    for(String part:parts) {
                        double[] v=models.embed(part);
                        check(v.length>0 && (dims==0 || dims==v.length),"Model dimension changed");
                        dims=v.length;
                        ids.add(serial);
                        items.add(new Item(serial++,part,"doc",v));
                    }
                    docs=new Index(items);
                    for(int i=0;i<ids.size();i++) titles.put(ids.get(i),labels.get(i));
                    return Map.of("ids",ids,"chunks",ids.size(),"dims",dims);
                }
                case "POST /doc/search","POST /doc/ask": {
                    String question=field(body,"question",500);
                    int k=body.has("k")?body.get("k").getAsInt():3;
                    check(k>=1 && k<=10,"Choose 1–10 sources");
                    check(!titles.isEmpty(),"Add a document first");
                    Index source=docs;
                    if(body.has("source")) {
                        String title=field(body,"source",120);
                        source=new Index(docs.items.values().stream().filter(i->title.equals(titles.get(i.id()))).toList());
                        check(!source.items.isEmpty(),"Select an available source");
                    }
                    var hits=source.search(models.embed(question),k,"cosine","hnsw");
                    var contexts=hits.stream().map(h->Map.of("id",h.id(),"title",titles.get(h.id()),"text",h.metadata(),"distance",h.distance())).toList();
                    if(route.endsWith("search")) return Map.of("contexts",contexts);
                    return Map.of("contexts",contexts,"answer",models.answer(question,hits),"model",Models.chat,"docCount",titles.size());
                }
                case "POST /reset": {
                    docs=new Index(List.of()); titles.clear(); demo=seed;
                    return Map.of("ok",true);
                }
                default: throw new IllegalArgumentException("Unknown route");
            }
        }
    }

    static void handle(HttpExchange x) throws java.io.IOException {
        try(x) {
            var headers=x.getResponseHeaders();
            headers.set("Cache-Control","no-store");
            headers.set("X-Content-Type-Options","nosniff");
            headers.set("X-Frame-Options","DENY");
            String route=x.getRequestMethod()+" "+x.getRequestURI().getPath();
            boolean html=route.equals("GET /");
            headers.set("Content-Type",(html?"text/html":"application/json")+"; charset=utf-8");
            int code=200;
            byte[] data;
            if(html) data=page;
            else if(assets.containsKey(route)) {
                var file=Path.of(assets.get(route));
                headers.set("Content-Type",route.endsWith(".css")?"text/css":"text/javascript");
                if(Files.isRegularFile(file)) data=Files.readAllBytes(file);
                else {code=404;data=new byte[0];}
            }
            else if(route.equals("GET /healthz")) data="{\"ok\":true}".getBytes(UTF_8);
            else if(!work.tryAcquire()) {code=429;data="{\"error\":\"Busy, retry shortly\"}".getBytes(UTF_8);}
            else try {
                var params=new HashMap<String,String>();
                String raw=x.getRequestURI().getRawQuery();
                if(raw!=null) for(String pair:raw.split("&")) {
                    String[] a=pair.split("=",2);
                    if(a.length==2) params.put(a[0],URLDecoder.decode(a[1],UTF_8));
                }
                int limit=route.equals("POST /dataset/import")?262144:65536;
                byte[] bytes=x.getRequestBody().readNBytes(limit+1);
                check(bytes.length<=limit,"Payload too large");
                JsonObject body=bytes.length==0?new JsonObject():json.fromJson(new String(bytes,UTF_8),JsonObject.class);
                check(body!=null,"Invalid body");
                String id=x.getRequestHeaders().getFirst("X-Session");
                if(id==null) {
                    String cookie=x.getRequestHeaders().getFirst("Cookie");
                    if(cookie!=null) for(String part:cookie.split(";\\s*")) if(part.startsWith("vector=")) id=part.substring(7);
                    if(id==null) {
                        id=UUID.randomUUID().toString();
                        headers.add("Set-Cookie","vector="+id+"; HttpOnly; SameSite=Strict; Path=/");
                    }
                }
                data=json.toJson(space(id).route(route,params,body)).getBytes(UTF_8);
            } catch(IllegalArgumentException|JsonParseException e) {
                code=400;
                data=json.toJson(Map.of("error",e.getClass()==IllegalArgumentException.class?e.getMessage():"Invalid input")).getBytes(UTF_8);
            } catch(Exception e) {
                code=503; data="{\"error\":\"Service unavailable. Retry shortly.\"}".getBytes(UTF_8);
            } finally {work.release();}
            x.sendResponseHeaders(code,data.length);
            x.getResponseBody().write(data);
        }
    }
    public static void main(String[] args) throws Exception {
        seed=new Index(List.of(json.fromJson(Files.readString(Path.of("demo.json")),Item[].class)));
        page=Files.readAllBytes(Path.of("index.html"));
        models=new Models();
        int port=Integer.parseInt(System.getenv().getOrDefault("PORT","8080"));
        var server=HttpServer.create(new InetSocketAddress(System.getenv().getOrDefault("HOST","127.0.0.1"),port),64);
        server.createContext("/",Server::handle);
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.start();
        System.out.println("VectorDB ready on "+port);
    }
}
