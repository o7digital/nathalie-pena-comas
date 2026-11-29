"""Recipient-scoped Nathalie OTP delivery through the existing O7 Mailcow relay."""
import hmac, json, os, re, smtplib, time, threading
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
TOKEN=os.environ['NATHALIE_MAIL_TOKEN']
RECIPIENT=os.environ['NATHALIE_MAIL_TO']
SENDER=os.environ.get('NATHALIE_MAIL_FROM','no-reply@o7digitalgroup.com')
LOCK=threading.Lock();SENT=[]
def send_code(payload):
    if not isinstance(payload,dict) or set(payload)!={'code','requestId'} or not isinstance(payload['code'],str) or not re.fullmatch(r'[0-9]{6}',payload['code']) or not isinstance(payload['requestId'],str) or not re.fullmatch(r'[a-f0-9-]{36}',payload['requestId']):raise ValueError()
    with LOCK:
        cutoff=time.time()-600;SENT[:]=[sent for sent in SENT if sent>cutoff]
        if len(SENT)>=6:raise ValueError()
        SENT.append(time.time())
    message=EmailMessage();message['From']='Nathalie Studio <'+SENDER+'>';message['To']=RECIPIENT
    message['Subject']='Nathalie Studio — Código para cambiar tu contraseña'
    message['Date']=formatdate(localtime=False);message['Message-ID']=make_msgid(domain=SENDER.split('@')[1]);message['X-Nathalie-Request']=payload['requestId']
    message.set_content('Hola Nathalie,\n\nTu código de verificación es: '+payload['code']+'\n\nIntroduce este código únicamente en Mi cuenta, dentro de tu Studio:\nhttps://studio-dev-4236.up.railway.app/#account\n\nCaduca en diez minutos y solo se puede utilizar una vez. Te permite elegir o cambiar tu contraseña personal. No compartas el código.\n\nSi no solicitaste este cambio, ignora este mensaje: tu contraseña actual sigue vigente.\n\nNathalie Studio · O7 Digital')
    with smtplib.SMTP(os.environ.get('NATHALIE_SMTP_HOST','postfix-mailcow'),int(os.environ.get('NATHALIE_SMTP_PORT','25')),timeout=15) as smtp:
        smtp.ehlo();smtp.send_message(message)
    return {'queued':True,'messageId':message['Message-ID']}
class Handler(BaseHTTPRequestHandler):
    def reply(self,status,data):
        body=json.dumps(data).encode();self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
    def do_GET(self):
        if self.path=='/health':return self.reply(200,{'ok':True})
        self.reply(404,{'error':'Not found'})
    def do_POST(self):
        if not hmac.compare_digest(self.headers.get('Authorization',''),'Bearer '+TOKEN):return self.reply(401,{'error':'Unauthorized'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=512:return self.reply(413,{'error':'Invalid request'})
            return self.reply(200,send_code(json.loads(self.rfile.read(size))))
        except (ValueError,TypeError,KeyError):self.reply(400,{'error':'Invalid request'})
        except Exception:self.reply(503,{'error':'Delivery unavailable'})
    def log_message(self,*args):pass
if __name__=='__main__':ThreadingHTTPServer(('0.0.0.0',8080),Handler).serve_forever()
