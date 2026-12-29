import tempfile
import unittest
import torch
from nexus_ai.model import *
from nexus_ai.data import pair_tensor,split_records

class NexusTests(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(1)
        torch.manual_seed(42)
        self.cfg=Config(64,32,4,2,0)
        self.m=NexusModel(self.cfg).eval()
    def test_utf8_roundtrip(self):
        self.assertEqual(decode(encode("¡Hola, año! 🧠")),"¡Hola, año! 🧠")
    def test_shapes_and_gradients(self):
        ids=torch.tensor([[BOS,USER,65]])
        logits,loss=self.m(ids,torch.tensor([[USER,65,EOS]]))
        self.assertEqual(tuple(logits.shape),(1,3,VOCAB_SIZE))
        self.assertTrue(torch.isfinite(loss))
        loss.backward()
        self.assertTrue(torch.isfinite(self.m.tokens.weight.grad).all())
    def test_causality(self):
        a,_=self.m(torch.tensor([[BOS,USER,65,66]]))
        b,_=self.m(torch.tensor([[BOS,USER,65,67]]))
        torch.testing.assert_close(a[:,:3],b[:,:3],atol=1e-6,rtol=1e-5)
    def test_prompt_labels(self):
        x,y=pair_tensor({"user":"hola","assistant":"qué tal"},64)
        self.assertTrue((y[:7]==-100).all())
        self.assertIn(EOS,y.tolist())
        self.assertTrue((y[x==PAD]==-100).all())
    def test_checkpoint_roundtrip(self):
        with tempfile.TemporaryDirectory() as p:
            save_model(self.m,p,{"steps":3})
            restored,meta=load_model(p)
            ids=torch.tensor([[BOS,USER,65]])
            torch.testing.assert_close(self.m(ids)[0],restored(ids)[0])
            self.assertEqual(meta["training"]["steps"],3)
    def test_generate_bounds(self):
        out=self.m.generate(prompt_ids("Hola"),max_new=5)
        self.assertLessEqual(len(out),5)
        self.assertTrue(all(0<=x<256 for x in out))
    def test_split_prompt_isolation(self):
        rows=[{"user":str(i),"assistant":"A"} for i in range(10)]+[{"user":"0","assistant":"B"}]
        a,b=split_records(rows)
        self.assertFalse({x["user"] for x in a}&{x["user"] for x in b})
    def test_overlong_rejected(self):
        with self.assertRaises(ValueError):
            pair_tensor({"user":"a"*80,"assistant":"b"},64)

if __name__=="__main__":unittest.main()
