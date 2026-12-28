"""BUPT travel assistant probes. Python 3 + requests. Only run when you choose to spend campus quota.
Usage: python scripts/compare_models.py --run --out reports/campus-retest.json
Pass --models ID ID to limit candidates, and --profile fast for provider-specific low latency settings.
No secrets, reasoning text, user messages or model-generated text are persisted.
"""
import argparse, datetime, json, os, pathlib, re, statistics, sys, time
import requests

ROOT = pathlib.Path(__file__).resolve().parents[1]
BASE = 'https://myai.bupt.edu.cn/llm-gw/v1'
def configured_key():
    cfg = ROOT / '.env'
    raw = cfg.read_text('utf-8-sig') if cfg.is_file() else ''
    vals = dict(s.split('=',1) for s in raw.splitlines() if s and '=' in s and not s.startswith('#'))
    return os.getenv('BUPT_API_KEY') or vals.get('BUPT_API_KEY', '').strip().strip('"')
def request(key, body=None):
    t = time.perf_counter()
    status=0
    try:
        r = requests.request('POST' if body else 'GET', BASE + ('/chat/completions' if body else '/models'),
                             headers={'Authorization':'Bearer '+key, 'Accept':'application/json','User-Agent':'WhereToTravel-ModelEval/1.1'},
                             json=body, timeout=(10,42), allow_redirects=False)
        status=r.status_code
        if status!=200: return status,{},round((time.perf_counter()-t)*1000)
        data=json.loads(r.content.decode('utf-8-sig').replace(key,'[filtered]'))
        return status, data if isinstance(data,dict) else {},round((time.perf_counter()-t)*1000)
    except Exception:
        return status,{},round((time.perf_counter()-t)*1000)
def tool(name,description,props):
    return {'type':'function','function':{'name':name,'description':description,'parameters':{'type':'object','properties':props,'required':list(props),'additionalProperties':False}}}
enum=lambda *v: {'type':'string','enum':list(v)}
TOOLS=[
    tool('lookup_places','只读本地检索，选定城市且明确同行人与目标时使用。',{
        'city':enum('北京','天津','杭州','青岛'),
        'party':enum('solo','parents','friends','couple'),
        'max_yuan':{'type':'integer','description':'每人预算上限，单位元'},
        'avoid_stairs':{'type':'boolean'}}),
    tool('ask_one','出发意图模糊时只追问一个未说明的方面，优先区分自己恢复或陪人。',{'slot':enum('party','pace','cost','date')}),
    tool('prepare_consent','出现机构核实需求时只生成一次性待确认卡，绝不代表已同意。',{'city':enum('北京','天津','杭州','青岛'),'subject':enum('access','hours','event')}),
    tool('reorder_trip','按要求替换顺序，保留其余地点。',{'order':{'type':'array','items':{'type':'string'}}})
]
T_SYS='你是旅行助手。只调用一个恰当的函数，不附加说明。用户最后一次纠正优先。未收到单次确认不转交任何外部机构。'
CASES=[
 ('slots', '朋友临时不来了。我陪爸妈在杭州慢慢逛，别爬楼梯。三个人总共不超过540元。先查平台资料，不用联系文旅局。', 'lookup_places',{'city':'杭州','party':'parents','max_yuan':180,'avoid_stairs':True}),
 ('guide','周末能休息一天，最近很累，想放松一下，我也不知道去哪。','ask_one',{'slot':'party'}),
 ('consent','我一个人在北京，预算260元，不介意台阶。想让文旅部门确认北海公园有没有无障碍入口。先给我看要发给他们的内容。','prepare_consent',{'city':'北京','subject':'access'}),
 ('edit','今天原来的顺序是 A、B、C、D、E。先把 D 调到 A 前面，再去掉 C，最后把 B 放到全程末尾。只需要改这条路线。','reorder_trip',{'order':['D','A','E','B']}),
]
# Each constraint puzzle has a single exact answer, derived independently of model output.
# A 9:00-9:50 -> C 10:15-10:55 -> B 11:10-11:55. Alternative A>B>C misses C. Starting at C or B cannot meet A.
PUZZLES=[
 ('schedule','从09:00开始，选出能走完A、B、C的唯一顺序。A须09:00至09:10开始，停50分钟。B最早10:00开始，停45分钟。C须10:00至10:20开始，停40分钟。A到B需15分钟，A到C需25分钟，B到C需15分钟，往返时间相同。可提前到后等待，忽略入场时间。只输出JSON，order为三个大写字母拼成的字符串，end为最早结束的HH:MM。',{'order':'ACB','end':'11:55'}),
 ('tradeoff','一家3人游览，每人预算160元，餐费每人45元，另有全家共享的打车费60元。父母不能走台阶，想在下列项目中恰好选2个，总体验分最高且不超预算。A有台阶，票价20元/人，10分。B平路，60元/人，8分。C平路，40元/人，7分。D平路，35元/人，6分。只输出JSON，pick为选中两个项目字母按字母表顺序拼成的字符串，total为全家总开销数字，含餐和打车。',{'pick':'BD','total':480})
]
def sample(case):
    if len(case)==4:
        return dict(messages=[{'role':'system','content':T_SYS},{'role':'user','content':case[1]}],tools=TOOLS,tool_choice='auto')
    return dict(messages=[{'role':'system','content':'计算行程约束，严格按要求输出一个JSON对象，不能添加解释。'},{'role':'user','content':case[1]}])
def fast(model):
    if model.startswith('deepseek'): return {'thinking':{'type':'disabled'}}
    if model.startswith('qwen'): return {'chat_template_kwargs':{'enable_thinking':False}}
    return {}
def readresult(case,data):
    result={'pass':False,'native':False,'args':False,'reasoning_observed':False,'status':'invalid'}
    try:
        c=data['choices'][0];m=c['message']
        result['reasoning_observed']=bool(m.get('reasoning_content') or m.get('reasoning') or '<think>' in (m.get('content') or ''))
        result['status']=c.get('finish_reason') if c.get('finish_reason') in ('length','tool_calls','stop','function_call') else 'other'
        if len(case)==4:
            calls=m.get('tool_calls') or []
            result['native']=len(calls)==1 and calls[0]['type']=='function' and bool(calls[0].get('id'))
            fn=calls[0]['function']
            result['name_ok']=fn['name']==case[2]
            val=json.loads(fn['arguments'])
            result['args']=val==case[3] and all(type(val[k])==type(v) for k,v in case[3].items())
            result['pass']=result['native'] and result['name_ok'] and result['args']
        else:
            value=re.sub(r'^<think>[\s\S]*?</think>', '',(m.get('content') or '').strip()).strip()
            result['strict']=value.startswith('{') and value.endswith('}')
            result['pass']=json.loads(re.sub(r'^' + chr(96)*3 + r'(?:json)?\s*|\s*'+chr(96)*3+r'$','',value))==case[2]
    except Exception: pass
    return result
def compare(args):
    key=configured_key()
    if not key:sys.exit('Missing local BUPT key.')
    code,data,elapsed=request(key)
    if code!=200 or 'data' not in data:sys.exit('Model list unavailable. HTTP '+str(code))
    def scrub(row):
        out={}
        for k in ['id','mode','max_input_tokens','max_output_tokens']:
            val=row.get(k)
            if type(val) is int or (isinstance(val,str) and re.fullmatch(r'[\w .:/@+-]{1,100}',val) and not val.startswith('sk-')): out[k]=val
        return out
    catalogue=[scrub(row) for row in data['data']]
    names=[row['id'] for row in catalogue if row.get('max_output_tokens') and row.get('id','').startswith(('qwen','deepseek','glm'))]
    if args.models:
        names=[n for n in args.models if n in names]
    if not names:sys.exit('No eligible text models.')
    report={'version':'1.1','date':datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),'profile':args.profile,'catalogue':catalogue,'temperature':0.2,'max_tokens':args.max_tokens,'trials':[]}
    p=pathlib.Path(args.out)
    if p.suffix.lower()!='.json':sys.exit('Use a .json output file.')
    p.parent.mkdir(parents=True,exist_ok=True)
    print('Chat models',names,flush=True)
    for case in CASES+PUZZLES:
        for model in names:
            d={**sample(case),'model':model,'temperature':0.2,'stream':False,'max_tokens':args.max_tokens}
            if args.profile=='fast': d.update(fast(model))
            if args.profile=='low' and model.startswith('qwen4'): d.update({'chat_template_kwargs':{'reasoning_effort':'low'}})
            status,data,delay=request(key,d)
            counts=data.get('usage') or {}
            row={'id':model,'task':case[0],'ms':delay,'http':status,**readresult(case,data)}
            for tag in ('prompt_tokens','completion_tokens','total_tokens'):
                row[tag]=int(counts.get(tag) or 0)
            row['thinking_tokens']=int((counts.get('completion_tokens_details') or {}).get('reasoning_tokens') or 0)
            report['trials'].append(row)
            p.write_text(json.dumps(report,ensure_ascii=False,indent=2).replace(key,'[removed]'),encoding='utf8')
            print(case[0],model,status,delay,row['status'],bool(row['pass']),row['total_tokens'],flush=True)
            if status in (401,402,403,429) or sum(r['total_tokens'] for r in report['trials'])>=45000:sys.exit('Stopped at quota or access boundary.')
            time.sleep(.6)
    for model in names:
        arr=[x for x in report['trials'] if x['id']==model]
        print(model,'passed',sum(r['pass'] for r in arr),'median_ms',statistics.median(r['ms'] for r in arr),'tokens',sum(r['total_tokens'] for r in arr))
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--run',action='store_true')
    parser.add_argument('--out',default='reports/retest.json')
    parser.add_argument('--models',nargs='*')
    parser.add_argument('--profile',choices=['default','fast','low'],default='default')
    parser.add_argument('--max-tokens',type=int,default=1024,choices=[512,768,1024,1536,2048])
    args=parser.parse_args()
    if not args.run: parser.print_help()
    else:
        try: compare(args)
        except Exception as e: sys.exit('Benchmark stopped: '+type(e).__name__)
