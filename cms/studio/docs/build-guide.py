"""Build the Spanish Studio manual from reviewed text and read-only Firefox captures.

Run with the packages in requirements.txt. No credentials or network access needed.
"""
from pathlib import Path
from datetime import date
import json
from html import escape
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image, PageBreak, KeepTogether, Flowable
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from PIL import Image as PILImage

ROOT=Path(__file__).resolve().parent
NAVY=colors.HexColor('#142b49'); BLUE=colors.HexColor('#235bcb'); GOLD=colors.HexColor('#dcb75e'); INK=colors.HexColor('#20354f')
styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='DocChapter',fontName='Helvetica-Bold',fontSize=23,leading=28,textColor=NAVY,spaceAfter=15))
styles.add(ParagraphStyle(name='DocBody',fontName='Helvetica',fontSize=11,leading=16,textColor=INK,spaceAfter=10))
styles.add(ParagraphStyle(name='DocStep',parent=styles['DocBody'],leftIndent=17,firstLineIndent=-17,spaceAfter=8))
styles.add(ParagraphStyle(name='DocTip',parent=styles['DocBody'],fontSize=10,leading=14,backColor=colors.HexColor('#eef3fa'),borderPadding=10,spaceBefore=8,spaceAfter=15))
styles.add(ParagraphStyle(name='DocCaption',fontName='Helvetica',fontSize=8.5,leading=12,textColor=colors.HexColor('#586b85'),spaceBefore=7,spaceAfter=15))
styles.add(ParagraphStyle(name='DocTOC',fontName='Helvetica',fontSize=10,leading=16,textColor=INK,leftIndent=0,firstLineIndent=0,spaceBefore=5))

class Cover(Flowable):
    def __init__(self,updated):
        super().__init__();self.width=515;self.height=680;self.updated=updated
    def draw(self):
        c=self.canv;c.setFillColor(NAVY);c.roundRect(0,0,self.width,self.height,12,fill=1,stroke=0)
        c.setStrokeColor(GOLD);c.setLineWidth(3);c.line(34,610,481,610)
        c.setFillColor(GOLD);c.setFont('Helvetica-Bold',10);c.drawString(35,635,'NATHALIE PEÑA-COMAS · ARTIST STUDIO')
        c.setFillColor(colors.white);c.setFont('Helvetica-Bold',37);c.drawString(34,538,'Tu Studio,');c.drawString(34,493,'paso a paso.')
        c.setFont('Helvetica',19);c.drawString(35,442,'Guía de uso completa en español')
        for y,text in zip([387,362,337,312],['Textos, fotografías, vídeos y agenda','Textos editables en verde y ajustes de superusuario SEO','Contactos, propuestas, tareas, correos y redes','Informes, suscripción y recorridos interactivos']):
            c.setFont('Helvetica',12);c.drawString(35,y,text)
        c.setStrokeColor(GOLD);c.setLineWidth(1);c.line(35,239,480,239)
        c.setFont('Helvetica-Bold',12);c.drawString(35,207,'Manual ilustrado con capturas reales de la interfaz')
        c.setFont('Helvetica',10);c.drawString(35,173,'Versión actualizada · '+self.updated)
        c.drawString(35,148,'Las pantallas pueden evolucionar. Conserva esta guía como referencia.')
        c.setFillColor(GOLD);c.setFont('Helvetica-Bold',11);c.drawString(35,83,'ABRIR NATHALIE STUDIO')
        c.setFillColor(colors.white);c.setFont('Helvetica',10);c.drawString(35,62,'studio-dev-4236.up.railway.app')
        c.linkURL('https://studio-dev-4236.up.railway.app', (34,53,330,99), relative=1)

class Manual(SimpleDocTemplate):
    def afterFlowable(self,flowable):
        if isinstance(flowable,Paragraph) and flowable.style.name=='DocChapter':
            title=flowable.getPlainText();key=getattr(flowable,'bookmark','chapter-'+str(self.page))
            self.canv.bookmarkPage(key);self.canv.addOutlineEntry(title,key,0,False);self.notify('TOCEntry',(0,title,self.page,key))

def furniture(c,doc):
    if doc.page==1:return
    c.saveState();w,h=A4;c.setStrokeColor(GOLD);c.setLineWidth(.6);c.line(40,h-31,w-40,h-31)
    c.setFillColor(NAVY);c.setFont('Helvetica-Bold',8);c.drawString(40,h-23,'NATHALIE STUDIO · GUÍA DE USO')
    c.setFont('Helvetica',8);c.setFillColor(colors.HexColor('#64748b'));c.drawString(40,24,'Manual privado · Español · '+doc.revision_date);c.drawRightString(w-40,24,str(doc.page));c.restoreState()

def paragraph(text,style='DocBody'):
    return Paragraph(escape(text),styles[style])

def build():
    data=json.loads((ROOT/'manual-es.json').read_text());updated=date.fromisoformat(data['updatedAt'])
    months=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']
    story=[Cover(f'{updated.day} de {months[updated.month-1]} de {updated.year}'),PageBreak()]
    story.append(Paragraph('Cómo utilizar esta guía',styles['DocChapter']))
    for text in data['introduction']:story.append(paragraph(text))
    story.append(Paragraph('<b>Acceso:</b> <link href="https://studio-dev-4236.up.railway.app" color="#235bcb">Abrir Nathalie Studio</link><br/><b>Ayuda interactiva:</b> <link href="https://studio-dev-4236.up.railway.app/#guide" color="#235bcb">Guía de uso dentro del Studio</link>',styles['DocBody']))
    story.append(PageBreak());story.append(Paragraph('Índice interactivo',styles['DocChapter']));toc=TableOfContents();toc.levelStyles=[styles['DocTOC']];story.append(toc)
    number=0
    for index,chapter in enumerate(data['chapters'],1):
        story.append(PageBreak());h=Paragraph(f'{index:02d}. {escape(chapter["title"])}',styles['DocChapter']);h.bookmark='chapter-'+chapter['id'];story.append(h)
        story.append(paragraph(chapter['intro']))
        for screen in chapter.get('screens',[]):
            path=ROOT/'screenshots'/screen['file']
            if not path.is_file():raise RuntimeError('Missing reviewed screenshot: '+str(path))
            with PILImage.open(path) as im:w,h=im.size
            scale=min(515/w,350/h);number+=1
            story.append(KeepTogether([Image(str(path),width=w*scale,height=h*scale,hAlign='LEFT'),paragraph(f'Figura {number}. {screen["caption"]}','DocCaption')]))
        for n,text in enumerate(chapter.get('steps',[]),1):story.append(paragraph(f'{n}. {text}','DocStep'))
        for tip in chapter.get('tips',[]):story.append(paragraph(tip,'DocTip'))
    out=ROOT/'Guia-Nathalie-Studio-ES.pdf';doc=Manual(str(out),pagesize=A4,leftMargin=40,rightMargin=40,topMargin=48,bottomMargin=44,title='Guía de uso de Nathalie Studio',author='Nathalie Studio · O7',subject='Manual completo en español con capturas de pantalla',pageCompression=1)
    doc.revision_date=updated.strftime('%d/%m/%Y')
    doc.multiBuild(story,onFirstPage=furniture,onLaterPages=furniture)
    print('Spanish Studio PDF generated:',out)

if __name__=='__main__':build()
