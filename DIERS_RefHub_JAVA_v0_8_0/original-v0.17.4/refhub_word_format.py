"""Convert citeproc AST to explicitly formatted Word text runs, no document I/O."""
def runs(node):
    out=[]
    def walk(n, fmt):
        if isinstance(n,list):
            for x in n:walk(x,fmt)
            return
        if not isinstance(n,dict):return
        t,c=n.get('t'),n.get('c')
        flags={'Emph':'italic','Strong':'bold','Superscript':'superscript','Subscript':'subscript','SmallCaps':'smallCaps','Strikeout':'strike'}
        if t in flags:walk(c,{**fmt,flags[t]:True});return
        if t in ('Span','Link','Cite','Div'):walk(c[1],fmt);return
        if t=='Quoted':
            q='“' if c[0]['t']=='DoubleQuote' else '‘'
            emit(q,fmt);walk(c[1],fmt);emit('”' if q=='“' else '’',fmt);return
        if t=='Str':emit(c,fmt);return
        if t in ('Space','SoftBreak'):emit(' ',fmt);return
        if t=='LineBreak':emit('\v',fmt);return
        if t in ('Para','Plain'):walk(c,fmt);return
        raise ValueError('Nicht unterstütztes CSL-Format: '+str(t))
    def emit(s,f):
        if not s:return
        if out and out[-1]['format']==f:out[-1]['text']+=s
        else:out.append({'text':s,'format':dict(f)})
    walk(node,{})
    return out

def add_word_runs(result):
    for c in result.get('citationClusters',[]):c['runs']=runs(c['inlines'])
    for e in result.get('bibliographyEntries',[]):
        e['runs']=runs(e['blocks'])
    attrs=result.get('bibliographyAttributes') or ['',[],[]]
    options=dict(attrs[2])
    result['wordBibliographyLayout']={
        'hangingIndentPoints':36 if 'hanging-indent' in attrs[1] else 0,
        'lineSpacing':max(1,min(10,int(options.get('line-spacing','1')))),
        'entrySpacing':max(0,min(10,int(options.get('entry-spacing','1')))),
    }
    return result
