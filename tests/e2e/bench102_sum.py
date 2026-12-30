import json,sys
for f in sys.argv[1:]:
    d=json.load(open(f)); print('==',f,d['renderer'],d['version'])
    print(f"{'id':16}{'menuC':>7}{'menuR':>7}{'startC':>8}{'startR':>8}{'tri':>9}{'calls':>6}{'geo':>6}{'tex':>5}{'prog':>5}{'heap':>5}{'fps':>5}{'p95':>7}{'LT':>4}")
    for v in d['runs']:
        c=v.get('cold') or {}; ca=v.get('cached') or {}; s=v.get('steady') or {}
        g=lambda x,k: x.get(k) if x.get(k) is not None else '-'
        print(f"{v['id']:16}{g(c,'menuMs'):>7}{g(ca,'menuMs'):>7}{g(c,'startMs'):>8}{g(ca,'startMs'):>8}{g(s,'triangles'):>9}{g(s,'calls'):>6}{g(s,'geometries'):>6}{g(s,'textures'):>5}{g(s,'programs'):>5}{g(s,'heapMB'):>5}{g(s,'fpsAvg'):>5}{g(s,'p95'):>7}{g(s,'longTasks'):>4}", v.get('error','') or '')
