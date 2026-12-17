"""Word desktop bridge v0.16.0: read-only reference retrieval and document rendering.

This interim formatter is explicitly NOT a CSL implementation. It must not be
presented as publication-ready APA 7 or Vancouver formatting.
"""
import re
from collections import OrderedDict

import refhub_csl
from refhub_word_format import add_word_runs

STYLES = ('author-year-preview', 'numeric-preview')
TAG_PREFIX = 'RH:C:'
BIB_TAG = 'RH:BIB'


def reference_id(value):
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9-]{2,100}', value):
        raise ValueError('Ungültige Referenz-ID')
    return value


def _author_names(record):
    authors = record.get('authors', '')
    if isinstance(authors, list):
        parts = []
        for entry in authors:
            if isinstance(entry, dict):
                parts.append(str(entry.get('family') or entry.get('lastName') or entry.get('literal') or entry.get('name') or '').strip())
            elif isinstance(entry, str): parts.append(entry.strip())
        return [s for s in parts if s]
    if isinstance(authors, str):
        return [a.strip() for a in re.split(r'\s*;\s*|\s+\band\b\s+', authors) if a.strip()]
    return []


def author_label(record):
    names = _author_names(record)
    if not names:
        return 'Unbekannt'
    def surname(name):
        if ',' in name: return name.split(',', 1)[0].strip()
        tokens = name.split()
        return tokens[-1] if tokens else 'Unbekannt'
    if len(names) == 1: return surname(names[0])
    if len(names) == 2: return surname(names[0]) + ' & ' + surname(names[1])
    return surname(names[0]) + ' et al.'


def display_label(record):
    return f"{author_label(record)} ({record.get('year') or 'o. J.'}) — {record.get('title') or 'Ohne Titel'}"


def _entry(record, number, style):
    author = record.get('authors') or 'Unbekannt'
    if isinstance(author, list): author = ', '.join(_author_names(record))
    year = str(record.get('year') or 'o. J.')
    title = str(record.get('title') or 'Ohne Titel')
    venue = str(record.get('journal') or record.get('publisher') or '').strip()
    doi = str(record.get('doi') or '').strip()
    bits = [str(author).strip(), f'({year})', title]
    if venue: bits.append(venue)
    if doi: bits.append('https://doi.org/' + doi.removeprefix('https://doi.org/'))
    return (f'[{number}] ' if style == 'numeric-preview' else '') + '. '.join(b.rstrip(' .') for b in bits if b) + '.'


def render_document(refs, citation_ids, style='author-year-preview'):
    """Render citations and bibliography deterministically, without writing to SQLite.

    IDs are ordered as first encountered in Word. A missing record fails closed;
    it is never silently removed from the document or bibliography.
    """
    if style not in STYLES:
        if not isinstance(citation_ids,list) or len(citation_ids)>5000: raise ValueError('Ungültige Zitierliste')
        clusters=[x if isinstance(x,list) else [x] for x in citation_ids]
        if any(not c or len(c)>100 for c in clusters):raise ValueError('Ungültige Zitationsgruppe')
        by_id={r.get('id'):r for r in refs if isinstance(r,dict)}
        ordered={}
        for c in clusters:
            for i in c:
                reference_id(i)
                if i not in by_id:raise ValueError('Referenz nicht in der Bibliothek: '+i)
                ordered[i]=by_id[i]
        if not clusters:
            if style not in refhub_csl.styles():raise ValueError('Unbekannter Stil')
            return {'style':style,'citations':{},'citationClusters':[],'bibliographyEntries':[],'bibliography':'','count':0,'orderedIds':[]}
        return add_word_runs(refhub_csl.render(list(ordered.values()),clusters,style))
    if not isinstance(citation_ids, list) or len(citation_ids) > 5000:
        raise ValueError('Ungültige Zitierliste')
    if not isinstance(refs, list): raise ValueError('Bibliothek fehlt')
    by_id = {r.get('id'): r for r in refs if isinstance(r, dict)}
    order = OrderedDict()
    for id_ in citation_ids:
        reference_id(id_)
        if id_ not in by_id: raise ValueError('Referenz nicht in der Bibliothek: ' + id_)
        order.setdefault(id_, len(order) + 1)
    if style == 'author-year-preview':
        sorted_ids = sorted(order, key=lambda id_: (author_label(by_id[id_]).casefold(), str(by_id[id_].get('year','')),str(by_id[id_].get('title','')).casefold(),id_))
    else: sorted_ids = list(order)
    cites = {id_: (f'[{order[id_]}]' if style == 'numeric-preview' else f"({author_label(by_id[id_])}, {by_id[id_].get('year') or 'o. J.'})") for id_ in order}
    entries = [_entry(by_id[id_],order[id_],style) for id_ in sorted_ids]
    return {'style':style, 'citations':cites, 'bibliography':'\n'.join(entries), 'count':len(order),'orderedIds':sorted_ids}


def find_references(refs, term='', limit=100):
    if not isinstance(term, str) or len(term) > 200:raise ValueError('Ungültiger Suchbegriff')
    term = term.casefold().strip()
    matches = [r for r in refs if isinstance(r, dict) and isinstance(r.get('id'),str)
               and (not term or term in ' '.join(map(str,(r.get('title',''),r.get('authors',''),r.get('year',''),r.get('doi','')))).casefold())]
    return [{'id':r['id'],'label':display_label(r),'title':r.get('title','')} for r in matches[:min(max(int(limit),1),200)]]
