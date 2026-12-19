"""Build a product text embedding bank locally. No user photos or search terms."""
from pathlib import Path
from hashlib import sha256
from base64 import b64encode
import json, sys, os
import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer
from collections import defaultdict
os.environ['TOKENIZERS_PARALLELISM']='false'
root=Path(__file__).resolve().parents[1]
where=Path(sys.argv[1]) if len(sys.argv)>1 else root/'.netlify/model-eval'
fp='--fp16' in sys.argv
model='text_model_fp16.onnx' if fp else 'text_model_int8.onnx'
model_hash='711da56ada0a4aa11c7dd3320df741081a3cae4f0ae1b5e5c6d5b294738d0eb0' if fp else '3a0603d3a00c05a80a6ded4743c16aaac7b1e62cdcc7e362e7ce418659b96400'
for name,sha in [(model,model_hash),
                 ('tokenizer.json','cb9140fae3ac5122c972d37adf83e1248471a38147ad76f8215c8872c6fd8322')]:
    assert sha256((where/name).read_bytes()).hexdigest()==sha
tok=Tokenizer.from_file(str(where/'tokenizer.json'))
opts=ort.SessionOptions()
opts.intra_op_num_threads=3
opts.inter_op_num_threads=1
if fp:opts.graph_optimization_level=ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
sess=ort.InferenceSession(str(where/model),opts,providers=['CPUExecutionProvider'])
groups={}
for row in (root/'tools/categories.txt').read_text(encoding='utf8').splitlines():
    if not row.strip() or row.startswith('#'):continue
    name,*descriptions=[s.strip() for s in row.split('|')]
    assert name not in groups and descriptions
    groups[name]=descriptions
tasks=[]
for name,phrases in groups.items():
    for phrase in phrases:
        for kind,prompt in [('en','a photo of '+phrase+'.'),('shop','an online shopping product photo of '+phrase+'.')]:
            tasks.append((name,kind,prompt))
    if name!='-':
        tasks.append((name,'zh',name+'的商品展示图。'))
def unit(v):
    return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
data=defaultdict(list)
batch=12
for i in range(0,len(tasks),batch):
    part=tasks[i:i+batch]
    ids=np.array([t.ids for t in tok.encode_batch([s.lower() for _,_,s in part])],dtype='int64')
    assert ids.shape[1]==64
    v=unit(sess.run(['pooler_output'],{'input_ids':ids})[0])
    for (name,kind,_),u in zip(part,v):
        data[(name,kind)].append(u)
    if i%180==0:print(i,len(tasks),flush=True)
def vec(name,k):
    return unit(np.mean(data.get((name,k)) or data[name,'en'],axis=0))
labels=list(groups)
vectors=np.array([[vec(name,k) for k in ('en','shop','zh')] for name in labels])
np.savez(where/('labels-fp16.npz' if fp else 'labels.npz'),names=labels,v=vectors)
def save(file,weights):
    v=unit(np.average(vectors,axis=1,weights=weights))
    q=np.rint(v*127/np.max(np.abs(v),axis=1,keepdims=True)).astype(np.int8)
    out={'version':1,'names':labels,'embeddings':b64encode(q.tobytes()).decode('ascii')}
    file.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')
save(where/('categories-fp16.json' if fp else 'categories.json'),[.55,.35,.10])
print(len(labels),'labels',flush=True)
