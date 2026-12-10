#!/usr/bin/env python3
"""Scrub the Pigeon v1 spec blueprint HTML for public serving.

Removes Obvious viewer plumbing (host-bridge scripts, edit overlays,
snapshot refs, edit-mode class on <html>), converts the two prose em
dashes, and changes nothing else. Then proves the leak patterns absent.
Run: python3 scrub-spec.py <src> <dst>
"""
import re
import sys

src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
orig_len = len(s)

# 1. Drop Obvious viewer plumbing scripts. The blueprint runtime
#    (data-obvious-blueprint-runtime) and the bundled page code
#    (data-obvious-blueprint-code) carry the interactions and stay.
for tag in ('data-obvious-bridge', 'data-obvious-application-bridge',
            'data-obvious-blueprint-edit-source-map'):
    m = re.search(r'<script\b[^>]*' + tag + r'[^>]*>.*?</script>', s, flags=re.S)
    assert m, f'bridge script not found: {tag}'
    s = s[:m.start()] + s[m.end():]
    print(f'removed script {tag}')

# 2. Remove viewer edit-overlay divs (empty hidden divs, inert without
#    the removed bridge scripts).
n_before = len(re.findall(r'<div\b[^>]*obvious-region[^>]*>\s*</div>', s))
s = re.sub(r'<div\b[^>]*obvious-region[^>]*>\s*</div>\s*', '', s)
print(f'removed obvious-region divs x{n_before}')

# 3. Viewer-plumbing attributes that no kept script reads.
for attr in ('data-snapshot-ref', 'data-obvious-anchor',
             'data-obvious-edit-source-selector', 'data-obvious-mark-cursor',
             'data-bp-sidebar-wired', 'data-bp-theme-wired',
             'data-bp-search-wired',
             # Serialized runtime boot state: with "ready" baked in, the
             # blueprint runtime skips initialization on a fresh load and
             # no interaction (sidebar, theme, search, cite pane) wires up.
             'data-blueprint-runtime', 'data-bp-chrome-ready'):
    n = len(re.findall(r'\s+' + re.escape(attr) + r'="[^"]*"', s))
    s = re.sub(r'\s+' + re.escape(attr) + r'="[^"]*"', '', s)
    print(f'removed {attr} x{n}')

# 4. edit-mode class on the <html> tag only. CSS/JS inside <style> and
#    <script> blocks also mention .obvious-edit-mode as a selector; a
#    global replace would corrupt it. Removing the class makes those
#    selectors simply never match.
html_class_old = 'class="bp-sidebar-animate obvious-edit-mode"'
assert html_class_old in s, 'html edit-mode class not found'
s = s.replace(html_class_old, 'class="bp-sidebar-animate"')
print('removed obvious-edit-mode class from <html>')

# 5. Em dashes in user-visible copy. CSS/JS comments and the blank-cell
#    regex stay (invisible or technical); the two prose strings convert.
prose_old = 'Pigeon core consumers — Inbox and Ami'
assert prose_old in s, 'prose em dash not found'
s = s.replace(prose_old, 'Pigeon core consumers: Inbox and Ami')
tip_old = 'PR #${pr.number} — ${CI_LABEL[pr.ci]}'
assert tip_old in s, 'tooltip em dash not found'
s = s.replace(tip_old, 'PR #${pr.number}: ${CI_LABEL[pr.ci]}')
print('converted 2 prose em dashes')

open(dst, 'w', encoding='utf-8').write(s)
print(f'wrote {dst}: {orig_len} -> {len(s)} bytes')

# 6. Leak-pattern proof over the scrubbed output. Identifier and URL
#    patterns are checked over the WHOLE file (they could hide in scripts);
#    viewer-attribute tokens are checked only outside <script>/<style>,
#    because CSS selectors legitimately retain .obvious-edit-mode rules.
leftover = {}
full_pats = (r'todo_[A-Za-z0-9]+', r'OD-\d+', r'DB-\d+', r'art_[A-Za-z0-9]+',
             r'th_[A-Za-z0-9]{6,}', r'prj_[A-Za-z0-9]+', r'cmp_[A-Za-z0-9]+',
             r'woc_[A-Za-z0-9]+', r'app\.obvious\.ai', r'/prepare/artifacts',
             r'[A-Za-z0-9._%+-]+@obvious\.ai')
masked = re.sub(r'<script\b.*?</script>', lambda m: '\0' * len(m.group(0)), s, flags=re.S)
masked = re.sub(r'<style\b.*?</style>', lambda m: '\0' * len(m.group(0)), masked, flags=re.S)
markup_pats = (r'data-snapshot-ref', r'obvious-region', r'obvious-edit-mode',
               r'data-obvious-anchor', r'data-obvious-mark-cursor',
               r'data-obvious-edit-source-selector')
for pat in full_pats:
    hits = re.findall(pat, s)
    if hits:
        leftover[pat] = sorted(set(hits))
for pat in markup_pats:
    hits = re.findall(pat, masked)
    if hits:
        leftover[pat + ' (markup)'] = sorted(set(hits))
print('leak patterns remaining:', leftover or 'NONE')
