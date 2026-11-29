import importlib.util,os,unittest
from unittest.mock import patch
os.environ.setdefault('NATHALIE_MAIL_TOKEN','isolated-test-token')
os.environ.setdefault('NATHALIE_MAIL_TO','artist@example.test')
spec=importlib.util.spec_from_file_location('account_mail',os.path.join(os.path.dirname(__file__),'account-mail.py'));mail=importlib.util.module_from_spec(spec);spec.loader.exec_module(mail)
class MailTests(unittest.TestCase):
 def setUp(self):mail.SENT.clear()
 def test_recipient_and_message_are_server_owned(self):
  with patch.object(mail.smtplib,'SMTP') as transport:
   result=mail.send_code({'code':'123456','requestId':'00000000-0000-4000-a000-000000000001'})
   message=transport.return_value.__enter__.return_value.send_message.call_args.args[0]
   self.assertTrue(result['queued']);self.assertEqual(message['To'],'artist@example.test');self.assertIn('123456',message.get_content());self.assertIn('Nathalie Studio',message['Subject']);self.assertNotIn('contraseña provisional:',message.get_content())
 def test_request_cannot_override_recipient_or_template(self):
  with patch.object(mail.smtplib,'SMTP') as transport:
   for body in [{'code':'123456','requestId':'00000000-0000-4000-a000-000000000001','to':'foreign@example.test'},{'code':'x\r\nBad: header','requestId':'00000000-0000-4000-a000-000000000001'}]:
    with self.assertRaises(ValueError):mail.send_code(body)
   transport.assert_not_called()
 def test_mail_service_limits_outbound_codes(self):
  with patch.object(mail.smtplib,'SMTP'):
   for i in range(6):mail.send_code({'code':'123456','requestId':'00000000-0000-4000-a000-000000000001'})
   with self.assertRaises(ValueError):mail.send_code({'code':'123456','requestId':'00000000-0000-4000-a000-000000000001'})
if __name__=='__main__':unittest.main()
