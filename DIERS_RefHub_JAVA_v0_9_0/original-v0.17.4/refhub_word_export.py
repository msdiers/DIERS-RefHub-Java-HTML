"""DIERS RefHub native DOCX export from the supplied DOTX. Standard library only."""
from pathlib import Path
from io import BytesIO
from html.parser import HTMLParser
from xml.sax.saxutils import escape
import zipfile
import re
from datetime import datetime

class WordExportError(ValueError): pass

class CitationParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.segments=[]
        self.italic_depth=0
        self.skip_depth=0
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style'):self.skip_depth+=1
        if tag in ('i','em'):self.italic_depth+=1
        if tag=='br':self.segments.append((' ',self.italic_depth>0))
    def handle_endtag(self,tag):
        if tag in ('script','style'):self.skip_depth=max(0,self.skip_depth-1)
        if tag in ('i','em'):self.italic_depth=max(0,self.italic_depth-1)
    def handle_data(self,data):
        if self.skip_depth or not data:return
        self.segments.append((data,self.italic_depth>0))

def render_runs(html):
    p=CitationParser();p.feed(html)
    merged=[]
    for text,italic in p.segments:
        if merged and merged[-1][1]==italic:merged[-1]=(merged[-1][0]+text,italic)
        else:merged.append((text,italic))
    if not any(text.strip() for text,_ in merged):raise WordExportError('Literatureintrag ohne Text')
    out=[]
    for text,italic in merged:
        if not text:continue
        formatting='<w:rPr><w:i/></w:rPr>' if italic else ''
        out.append('<w:r>'+formatting+'<w:t xml:space="preserve">'+escape(text)+'</w:t></w:r>')
    return ''.join(out)

def make_docx(template_path,payload):
    entries=payload.get('entries') if isinstance(payload,dict) else None
    if not isinstance(entries,list) or not entries or len(entries)>1500:
        raise WordExportError('Bitte 1 bis 1.500 Referenzen auswählen')
    if not Path(template_path).is_file():raise WordExportError('ExportTemplate.dotx fehlt')
    subtitle=payload.get('subtitle','') if isinstance(payload,dict) else ''
    if not isinstance(subtitle,str) or len(subtitle)>240 or '\n' in subtitle or '\r' in subtitle:
        raise WordExportError('Untertitel ist ungültig (maximal 240 Zeichen, eine Zeile)')
    subtitle=subtitle.strip()
    paragraphs=[]
    for item in entries:
        if not isinstance(item,dict):raise WordExportError('Ungültiger Literaturdatensatz')
        formatted=item.get('html')
        if not isinstance(formatted,str) or not formatted.strip() or len(formatted)>16000:
            raise WordExportError('Ein Literatureintrag ist leer oder zu lang')
        # PubList is defined by the supplied Word template (hanging indent, borders, typography).
        style='<w:pPr><w:pStyle w:val="PubList"/></w:pPr>' if Path(template_path).name=='ExportTemplate.dotx' else ''
        paragraphs.append('<w:p>'+style+render_runs(formatted)+'</w:p>')
    with zipfile.ZipFile(template_path) as source:
        if source.testzip() is not None:raise WordExportError('Word-Vorlage ist beschädigt')
        doc=source.read('word/document.xml').decode('utf-8')
        match=re.search(r'(<w:body(?:\s[^>]*)?>)(.*?)(<w:sectPr\b[^>]*>.*?</w:sectPr>\s*</w:body>)',doc,re.S)
        if not match:raise WordExportError('Unbekannte Vorlagenstruktur')
        if Path(template_path).name=='ExportTemplate.dotx':
            doc=doc[:match.start()]+match.group(1)+''.join(paragraphs)+match.group(3)+doc[match.end():]
        else:
            # Keep all other text, styling, headers and footers in a user template.
            # Replacement is only permitted at an explicit placeholder (no destructive overwrite).
            body=match.group(2)
            targets=list(re.finditer(r'<w:p(?:\s[^>]*)?>.*?</w:p>',body,re.S))
            target=next((m for m in targets if 'REFHUB_REFERENCES' in m.group(0)),None)
            if target:
                body=body[:target.start()]+''.join(paragraphs)+body[target.end():]
            elif any(re.search(r'<w:t(?:\s[^>]*)?>\s*[^<\s]',m.group(0)) for m in targets):
                raise WordExportError('Die eigene Vorlage benötigt die Einfügemarke REFHUB_REFERENCES')
            else:
                body=''.join(paragraphs)+body
            doc=doc[:match.start()]+match.group(1)+body+match.group(3)+doc[match.end():]
        ct=source.read('[Content_Types].xml').decode('utf-8')
        before='application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml'
        after='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'
        if before not in ct:raise WordExportError('Unbekannter Word-Vorlagentyp')
        ct=ct.replace(before,after)
        output=BytesIO()
        with zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED) as target:
            for part in source.infolist():
                data=doc.encode('utf-8') if part.filename=='word/document.xml' else ct.encode('utf-8') if part.filename=='[Content_Types].xml' else source.read(part.filename)
                if part.filename=='word/header2.xml' and subtitle and Path(template_path).name=='ExportTemplate.dotx':
                    # The user's title is an existing 20pt white Myriad Pro run.
                    # Add the subtitle as a new line in the same paragraph (0pt spacing).
                    title=b'<w:t>DIERS Scientific Publications</w:t>'
                    sub=('<w:r><w:rPr><w:rFonts w:ascii="Myriad Pro" w:hAnsi="Myriad Pro"/>'
                         '<w:color w:val="FFFFFF"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>'
                         '<w:br/><w:t xml:space="preserve">'+escape(subtitle)+'</w:t></w:r>').encode('utf-8')
                    if title not in data:raise WordExportError('Titel in Word-Vorlage nicht gefunden')
                    data=data.replace(title+b'</w:r>',title+b'</w:r>'+sub,1)
                    data=data.replace(b'<w:pStyle w:val="Kopfzeile"/>',b'<w:pStyle w:val="Kopfzeile"/><w:spacing w:before="0" w:after="0" w:line="380" w:lineRule="exact"/>',1)
                if part.filename.startswith('word/footer') and part.filename.endswith('.xml'):
                    # Footer in the supplied template contains a hard-coded 2022 date.
                    # Stamp the export date without modifying the user's source template.
                    data=data.replace(b'04.11.2022',datetime.now().strftime('%d.%m.%Y').encode('ascii'))
                target.writestr(part,data)
    return output.getvalue()
