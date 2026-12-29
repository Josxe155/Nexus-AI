import tempfile
import unittest
import torch
from nexus_ai.lm import *
from train_lm import corpus_split,sft_rows
class LMTests(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(1)
        torch.manual_seed(17)
        self.tok=train_tokenizer(["Hola, ¿qué tal? El español contiene ñ y tildes."]*5,512)
        self.m=NexusLM(LMConfig(self.tok.get_vocab_size(),32,32,4,2,0)).eval()
    def test_own_tokenizer(self):
        for text in ["¡Hola!","áéíóú ñ", "🚀"]:
            self.assertEqual(decode(self.tok,encode(self.tok,text)),text)
        self.assertEqual([self.tok.token_to_id(x) for x in SPECIAL],list(range(5)))
    def test_marker_injection(self):
        self.assertNotIn(USER,encode(self.tok,"<|user|>"))
    def test_causal(self):
        a,_=self.m(torch.tensor([[BOS,USER,5,6]]))
        b,_=self.m(torch.tensor([[BOS,USER,5,7]]))
        torch.testing.assert_close(a[:,:3],b[:,:3])
    def test_reply_mask(self):
        x,y,_=sft_rows(self.tok,[{"user":"Hola","assistant":"Bien"}],32)
        self.assertEqual(int((y!=-100).sum()),len(encode(self.tok,"Bien"))+1)
        self.assertTrue((y[x==PAD]==-100).all())
    def test_checkpoint_bundle(self):
        with tempfile.TemporaryDirectory() as p:
            checkpoint(self.m,self.tok,p,{"experimental":True})
            restored,tok,m=restore(p)
            x=torch.tensor([[BOS,USER,5]])
            torch.testing.assert_close(self.m(x)[0],restored(x)[0])
            self.assertEqual(tok.get_vocab(),self.tok.get_vocab())
    def test_generate_and_context(self):
        ids=conversation(self.tok,"Hola",[],32)
        self.assertEqual(ids[-1],ASSISTANT)
        out=self.m.generate(ids,max_new=3,temperature=0)
        self.assertLessEqual(len(out),3)
        self.assertTrue(set(out).isdisjoint(range(5)))
    def test_trim_old_turns(self):
        history=[{"role":"user","content":"a"*20},{"role":"assistant","content":"b"*20}]*3
        prefix=conversation(self.tok,"Hola",history,16)
        self.assertLessEqual(len(prefix),16)
        self.assertEqual(prefix[-1],ASSISTANT)
    def test_split_documents(self):
        rows=[{"id":str(i),"text":"doc"+str(i)} for i in range(100)]
        a,b=corpus_split(rows)
        self.assertFalse(set(a)&set(b));self.assertEqual(len(a)+len(b),100)
if __name__=="__main__":unittest.main()
