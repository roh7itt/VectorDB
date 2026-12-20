import java.util.*;

record Item(int id, String metadata, String category, double[] embedding) {}
record Hit(int id, String metadata, String category, double[] embedding, double distance)
        implements Comparable<Hit> {
    public int compareTo(Hit other) {
        int cmp = Double.compare(distance, other.distance);
        return cmp == 0 ? Integer.compare(id, other.id) : cmp;
    }
}

class Index {
    static final List<String> algorithms = List.of("bruteforce","kdtree","hnsw");
    static final List<String> metrics = List.of("cosine","euclidean","manhattan");
    record Tree(Item item, Tree left, Tree right) {}
    final Map<Integer,Item> items = new LinkedHashMap<>();
    final List<Map<Integer,List<Integer>>> layers = new ArrayList<>();
    final Random random = new Random(42);
    Tree root;
    int entry;

    Index(Collection<Item> data) {
        for (Item item : data) add(item);
        root = build(new ArrayList<>(data), 0);
    }

    Tree build(List<Item> data, int depth) {
        if (data.isEmpty()) return null;
        int axis = depth % data.getFirst().embedding().length;
        data.sort(Comparator.comparingDouble(i -> i.embedding()[axis]));
        int mid = data.size()/2;
        return new Tree(data.get(mid), build(data.subList(0,mid),depth+1),
            build(data.subList(mid+1,data.size()),depth+1));
    }

    static Hit score(Item item, double[] q, String metric) {
        double sum=0, aa=0, bb=0;
        for (int i=0; i<q.length; i++) {
            double a=q[i], b=item.embedding()[i];
            switch (metric) {
                case "cosine" -> { sum+=a*b; aa+=a*a; bb+=b*b; }
                case "manhattan" -> sum+=Math.abs(a-b);
                default -> sum+=(a-b)*(a-b);
            }
        }
        double distance = switch (metric) {
            case "cosine" -> aa*bb==0 ? 1 : Math.max(0,1-sum/Math.sqrt(aa*bb));
            case "manhattan" -> sum;
            default -> Math.sqrt(sum);
        };
        return new Hit(item.id(),item.metadata(),item.category(),item.embedding(),distance);
    }

    void visit(Tree node, int depth, double[] q, int k, String metric, PriorityQueue<Hit> best) {
        if (node==null) return;
        best.add(score(node.item,q,metric));
        if (best.size()>k) best.poll();
        int axis=depth%q.length;
        double delta=q[axis]-node.item.embedding()[axis];
        visit(delta<0?node.left:node.right,depth+1,q,k,metric,best);
        // Raw coordinate separation cannot bound cosine distance.
        if (metric.equals("cosine") || best.size()<k || Math.abs(delta)<=best.peek().distance())
            visit(delta<0?node.right:node.left,depth+1,q,k,metric,best);
    }

    List<Hit> beam(int level, int start, double[] q, String metric, int width) {
        var pending=new PriorityQueue<Hit>();
        var best=new PriorityQueue<Hit>(Comparator.reverseOrder());
        var seen=new HashSet<Integer>();
        seen.add(start);
        pending.add(score(items.get(start),q,metric));
        best.add(pending.peek());
        while (!pending.isEmpty()) {
            Hit current=pending.poll();
            if (best.size()==width && current.compareTo(best.peek())>0) break;
            for (int id:layers.get(level).get(current.id())) {
                if (!seen.add(id)) continue;
                Hit hit=score(items.get(id),q,metric);
                if (best.size()<width || hit.compareTo(best.peek())<0) {
                    pending.add(hit);
                    best.add(hit);
                    if (best.size()>width) best.poll();
                }
            }
        }
        return best.stream().sorted().toList();
    }

    void add(Item item) {
        int height=0, id=item.id(), cursor=entry;
        while (random.nextDouble()<0.25) height++;
        items.put(id,item);
        for (int l=layers.size()-1;l>=0;l--) {
            var near=beam(l,cursor,item.embedding(),"cosine",l>height?1:48);
            cursor=near.getFirst().id();
            if (l>height) continue;
            var layer=layers.get(l);
            var links=new ArrayList<Integer>();
            layer.put(id,links);
            int limit=l==0?16:8;
            for (Hit h:near.stream().limit(limit).toList()) {
                links.add(h.id());
                var reverse=layer.get(h.id());
                reverse.add(id);
                if (reverse.size()>limit) {
                    reverse.sort(Comparator.comparingDouble(n -> score(items.get(n),h.embedding(),"cosine").distance()));
                    reverse.removeLast();
                }
            }
        }
        while (layers.size()<=height) {
            var layer=new LinkedHashMap<Integer,List<Integer>>();
            layer.put(id,new ArrayList<>());
            layers.add(layer);
            entry=id;
        }
    }

    List<Hit> search(double[] q,int k,String metric,String algo) {
        if (items.isEmpty()) return List.of();
        if (algo.equals("hnsw")) {
            int cursor=entry;
            for (int l=layers.size()-1;l>0;l--) cursor=beam(l,cursor,q,metric,1).getFirst().id();
            return beam(0,cursor,q,metric,Math.max(40,k)).stream().limit(k).toList();
        }
        if (algo.equals("kdtree")) {
            var best=new PriorityQueue<Hit>(Comparator.reverseOrder());
            visit(root,0,q,k,metric,best);
            return best.stream().sorted().toList();
        }
        return items.values().stream().map(i->score(i,q,metric)).sorted().limit(k).toList();
    }

    Object info() {
        var edges=new ArrayList<Object>();
        var counts=new ArrayList<Integer>();
        for (int l=0;l<layers.size();l++) {
            int before=edges.size();
            for (var e:layers.get(l).entrySet())
                for (int dst:e.getValue()) edges.add(Map.of("src",e.getKey(),"dst",dst,"lyr",l));
            counts.add(edges.size()-before);
        }
        var nodes=items.values().stream().map(i->Map.of("id",i.id(),"metadata",i.metadata(),
            "category",i.category(),"maxLyr",layers.stream().filter(l->l.containsKey(i.id())).count()-1)).toList();
        return Map.of("nodes",nodes,"edges",edges,"nodeCount",items.size(),"topLayer",layers.size()-1,
            "nodesPerLayer",layers.stream().map(Map::size).toList(),"edgesPerLayer",counts);
    }
}
