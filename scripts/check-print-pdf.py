#!/usr/bin/env python3
"""또 한 살 인쇄 PDF 구조 검사 (표준 라이브러리만 사용, 외부 도구 없음).

사용법:
  python3 -I scripts/check-print-pdf.py <파일.pdf> [--pages 14] [--size-mm 214x301]

검사 항목
  - PDF 버전, 파일 크기, 쪽수, 쪽별 MediaBox(mm), TrimBox, BleedBox
  - 글꼴: /Font 리소스, Type Font 객체, 텍스트 연산자(BT, Tj, TJ). 있으면 FAIL (글자는 글리프 경로여야 함)
  - 투명도: /SMask, /CA 또는 /ca 1 미만, 블렌드 모드(Normal 아님), 투명 그룹. 있으면 FAIL
  - 색 공간: DeviceCMYK 또는 ICCBased N=4 기대. DeviceRGB, DeviceGray, ICCBased RGB 등은 WARN
  - 이미지 실효 해상도(배치 크기 기준). 290 미만 WARN, 200 미만 FAIL
  - CMYK 색 값: k/K와 CMYK 공간의 sc/scn/SC/SCN 4값. 0 0 0 1은 K100 PASS, C, M, Y가 모두 0.3 이상이고 K가 0.5 이상이면 진한 네 색 WARN
  - 이미지 객체별 필터와 데이터 바이트(INFO), JPEG CMYK는 Decode 배열(INFO). 파일이 80MB를 넘으면 WARN

한계
  - 구조만 본다. 교정지 색과 글자 위치는 기기와 인쇄소 교정으로 확인한다.
  - FlateDecode만 푼다. DCTDecode(JPEG) 이미지는 사전 값만 본다.
  - 암호화된 PDF는 검사하지 않는다(FAIL로 알린다).
종료 코드: FAIL이 있으면 1, 없으면 0. 검사 불가면 2.
"""
import argparse
import math
import os
import re
import sys
import zlib

DPI_WARN = 290.0
DPI_FAIL = 200.0
SIZE_WARN_MB = 80
WS = b" \t\r\n\x0c\x00"
DELIM = frozenset(b"()<>[]{}/%")
NUM_RE = re.compile(rb"[+-]?(?:\d+\.?\d*|\.\d+)")
REF_RE = re.compile(rb"\s+(\d+)\s+R(?![A-Za-z])")  # 객체 번호 뒤의 세대 번호와 R
OBJ_RE = re.compile(rb"(\d+)\s+(\d+)\s+obj\b")
TOKEN_RE = re.compile(rb"/[^\s/\[\]()<>{}%]*|[+-]?(?:\d+\.?\d*|\.\d+)|[A-Za-z'\"*][A-Za-z0-9*'\"]*|[\[\]{}()<>]")


class PName(str):
    pass


class Kw(str):
    pass


class Ref(object):
    __slots__ = ("num", "gen")

    def __init__(self, num, gen):
        self.num = num
        self.gen = gen


class PdfError(Exception):
    pass


# ---------- 파서 ----------

def skip_ws(d, i):
    n = len(d)
    while i < n:
        c = d[i]
        if c in WS:
            i += 1
        elif c == 0x25:  # %
            while i < n and d[i] not in (0x0A, 0x0D):
                i += 1
        else:
            break
    return i


def read_regular(d, i):
    j = i
    n = len(d)
    while j < n and d[j] not in WS and d[j] not in DELIM:
        j += 1
    return d[i:j], j


def parse_name(d, i):
    tok, j = read_regular(d, i + 1)
    s = re.sub(rb"#([0-9A-Fa-f]{2})", lambda m: bytes([int(m.group(1), 16)]), tok)
    return PName(s.decode("latin-1")), j


def parse_value(d, i):
    i = skip_ws(d, i)
    if i >= len(d):
        raise PdfError("EOF")
    if d.startswith(b"<<", i):
        i += 2
        out = {}
        while True:
            i = skip_ws(d, i)
            if d.startswith(b">>", i):
                return out, i + 2
            if i >= len(d):
                raise PdfError("dict EOF")
            if d[i:i + 1] != b"/":
                _, i = parse_value(d, i)  # 잘못된 키는 버린다
                continue
            key, i = parse_name(d, i)
            val, i = parse_value(d, i)
            out[key] = val
    if d[i:i + 1] == b"[":
        i += 1
        arr = []
        while True:
            i = skip_ws(d, i)
            if d[i:i + 1] == b"]":
                return arr, i + 1
            if i >= len(d):
                raise PdfError("array EOF")
            val, i = parse_value(d, i)
            arr.append(val)
    if d[i:i + 1] == b"/":
        return parse_name(d, i)
    if d[i:i + 1] == b"(":  # 문자열 내용은 쓰지 않는다
        depth, j = 1, i + 1
        while j < len(d) and depth:
            c = d[j]
            if c == 0x5C:
                j += 2
                continue
            if c == 0x28:
                depth += 1
            elif c == 0x29:
                depth -= 1
            j += 1
        return b"", j
    if d[i:i + 1] == b"<":
        end = d.index(b">", i)
        return b"", end + 1
    tok, j = read_regular(d, i)
    if not tok:
        raise PdfError("bad token at %d" % i)
    if NUM_RE.fullmatch(tok):
        num = float(tok) if b"." in tok else int(tok)
        if isinstance(num, int):
            m = REF_RE.match(d, j)
            if m:
                return Ref(num, int(m.group(1))), m.end()
        return num, j
    if tok == b"true":
        return True, j
    if tok == b"false":
        return False, j
    if tok == b"null":
        return None, j
    return Kw(tok.decode("latin-1")), j


# ---------- 문서 ----------

class Doc(object):
    def __init__(self, data):
        self.data = data
        self.objs = self._load()
        self._expand_object_streams()

    def _load(self):
        d = self.data
        objs = {}
        pos = 0
        while True:
            m = OBJ_RE.search(d, pos)
            if not m:
                break
            num = int(m.group(1))
            try:
                val, i = parse_value(d, m.end())
                i = skip_ws(d, i)
                raw = None
                if d.startswith(b"stream", i):
                    i += 6
                    if d[i:i + 2] == b"\r\n":
                        i += 2
                    elif d[i:i + 1] in (b"\n", b"\r"):
                        i += 1
                    length = val.get("Length") if isinstance(val, dict) else None
                    end = -1
                    if isinstance(length, int):
                        k = skip_ws(d, i + length)
                        if d.startswith(b"endstream", k):
                            end = i + length
                    if end < 0:
                        end = d.find(b"endstream", i)
                        if end < 0:
                            raise PdfError("endstream 없음")
                        raw = d[i:end]
                        if raw.endswith(b"\r\n"):
                            raw = raw[:-2]
                        elif raw.endswith(b"\n") or raw.endswith(b"\r"):
                            raw = raw[:-1]
                    else:
                        raw = d[i:end]
                    i = end + len(b"endstream")
                objs[num] = (val, raw)
                pos = i
            except Exception:
                pos = m.end()
        return objs

    def _expand_object_streams(self):
        extra = {}
        for val, raw in list(self.objs.values()):
            if not isinstance(val, dict) or val.get("Type") != PName("ObjStm") or raw is None:
                continue
            data = self.inflate(val, raw)
            if data is None:
                continue
            try:
                n = int(self.res(val.get("N")) or 0)
                first = int(self.res(val.get("First")) or 0)
                head = data[:first].split()
                for k in range(n):
                    onum = int(head[2 * k])
                    off = int(head[2 * k + 1])
                    v, _ = parse_value(data, first + off)
                    if onum not in self.objs:
                        extra[onum] = (v, None)
            except Exception:
                continue
        self.objs.update(extra)

    def res(self, v):
        depth = 0
        while isinstance(v, Ref) and depth < 20:
            ent = self.objs.get(v.num)
            v = ent[0] if ent else None
            depth += 1
        return v

    def inflate(self, dct, raw):
        filt = self.res(dct.get("Filter"))
        names = filt if isinstance(filt, list) else [filt]
        data = raw
        for f in names:
            f = self.res(f)
            if f in (PName("FlateDecode"), PName("Fl")):
                try:
                    data = zlib.decompress(data)
                except zlib.error:
                    return None
            else:
                return None
        return data

    def stream_of(self, v):
        """간접 참조된 스트림을 (사전, 풀린 바이트)로. 풀 수 없으면 바이트는 None."""
        if not isinstance(v, Ref):
            return None, None
        ent = self.objs.get(v.num)
        if not ent or not isinstance(ent[0], dict):
            return None, None
        d, raw = ent
        return d, (self.inflate(d, raw) if raw is not None else None)

    def content_bytes(self, contents):
        parts = contents if isinstance(contents, list) else [contents]
        out = []
        for p in parts:
            _, b = self.stream_of(p)
            if b is not None:
                out.append(b)
        return b"\n".join(out)

    def pages(self):
        cat = None
        for val, _ in self.objs.values():
            if isinstance(val, dict) and val.get("Type") == PName("Catalog"):
                cat = val
                break
        result = []
        if cat is None:
            for val, _ in self.objs.values():
                if isinstance(val, dict) and val.get("Type") == PName("Page"):
                    result.append((val, {}))
            return result

        def walk(ref, inh, depth):
            node = self.res(ref)
            if not isinstance(node, dict) or depth > 50:
                return
            inh2 = dict(inh)
            for k in ("MediaBox", "Resources", "Rotate", "CropBox"):
                if k in node:
                    inh2[k] = node[k]
            if "Kids" in node:
                for kid in self.res(node["Kids"]) or []:
                    walk(kid, inh2, depth + 1)
            else:
                result.append((node, inh2))

        walk(cat.get("Pages"), {}, 0)
        return result


# ---------- 색 공간, 콘텐츠 분석 ----------

def cs_family(doc, v):
    """(분류, 이름). 분류는 CMYK, RGB, GRAY, OTHER 중 하나."""
    v = doc.res(v)
    if isinstance(v, PName):
        s = str(v)
        if s == "DeviceCMYK":
            return "CMYK", s
        if s == "DeviceRGB":
            return "RGB", s
        if s == "DeviceGray":
            return "GRAY", s
        return "OTHER", s
    if isinstance(v, list) and v:
        head = str(doc.res(v[0]))
        if head == "ICCBased" and len(v) > 1:
            sd, _ = doc.stream_of(v[1])
            n = sd.get("N") if sd else None
            fam = {4: "CMYK", 3: "RGB", 1: "GRAY"}.get(n, "OTHER")
            return fam, "ICCBased(N=%s)" % n
        if head == "Indexed" and len(v) > 1:
            return "OTHER", "Indexed(%s)" % cs_family(doc, v[1])[1]
        return "OTHER", head
    return "OTHER", "알 수 없음"


def new_stats():
    return {"bt": 0, "text_ops": 0, "rgb": 0, "gray": 0, "cmyk_direct": 0,
            "cs": [], "gs_issues": [], "placements": [], "inline": 0, "shading": 0,
            "colors": [], "cmyk_scn": 0}


RICH_MIN = 0.3   # C, M, Y가 모두 이 값 이상이고 K가 0.5 이상이면 진한 네 색 섞임으로 본다
EPS = 0.001


def classify_cmyk(v):
    c, m, y, k = v
    if max(c, m, y) <= EPS and k >= 1 - EPS:
        return "K100"
    if min(c, m, y) >= RICH_MIN and k >= 0.5:
        return "진한 네 색"
    if max(c, m, y, k) <= EPS:
        return "흰색"
    if max(c, m, y) <= EPS:
        return "K 계열 tint"
    return "CMYK 혼합"


def fmt_cmyk(v):
    return "(%s)" % " ".join("%g" % x for x in v)


def check_gs(doc, g, name, st):
    g = doc.res(g)
    if not isinstance(g, dict):
        return
    for key in ("CA", "ca"):
        if key in g:
            v = doc.res(g[key])
            if isinstance(v, (int, float)) and v < 1:
                st["gs_issues"].append("%s %s = %s" % (name, key, v))
    if "SMask" in g and doc.res(g["SMask"]) != PName("None"):
        st["gs_issues"].append("%s SMask 있음" % name)
    if "BM" in g:
        bm = doc.res(g["BM"])
        names = bm if isinstance(bm, list) else [bm]
        if any(str(doc.res(x)) not in ("Normal", "Compatible") for x in names):
            st["gs_issues"].append("%s 블렌드 모드 %s" % (name, names))


def mat_mul(m, b):
    a, bb, c, d, e, f = m
    b0, b1, b2, b3, b4, b5 = b
    return (a * b0 + bb * b2, a * b1 + bb * b3, c * b0 + d * b2, c * b1 + d * b3,
            e * b0 + f * b2 + b4, e * b1 + f * b3 + b5)


def image_dpi(w, h, ctm):
    lx = math.hypot(ctm[0], ctm[1]) / 72.0
    ly = math.hypot(ctm[2], ctm[3]) / 72.0
    if lx <= 0 or ly <= 0:
        return None
    return min(w / lx, h / ly)


def analyze(doc, content, res, ctm0, depth, st):
    if depth > 6:
        return
    res = doc.res(res) if res is not None else {}
    res = res if isinstance(res, dict) else {}
    # 문자열 안의 내용은 토큰으로 보지 않는다
    content = re.sub(rb"\((?:\\.|[^\\()])*\)", b"()", content)
    content = re.sub(rb"<[0-9A-Fa-f\s]*>", b"<>", content)
    csmap = doc.res(res.get("ColorSpace")) or {}
    gsmap = doc.res(res.get("ExtGState")) or {}
    xomap = doc.res(res.get("XObject")) or {}
    ctm = ctm0
    stack = []   # (ctm, 채움 색 공간, 선 색 공간), q/Q로 함께 저장한다
    fill_cs = "GRAY"    # 초기 색 공간은 DeviceGray
    stroke_cs = "GRAY"
    ops = []
    for m in TOKEN_RE.finditer(content):
        tok = m.group(0)
        c = tok[:1]
        if c == b"/":
            ops.append(PName(tok[1:].decode("latin-1")))
            continue
        if c in b"+-.0123456789" and NUM_RE.fullmatch(tok):
            ops.append(float(tok))
            continue
        if c in b"[]{}()<>":
            continue
        op = tok.decode("latin-1")
        nums = [x for x in ops if isinstance(x, float)]
        if op == "q":
            stack.append((ctm, fill_cs, stroke_cs))
        elif op == "Q":
            if stack:
                ctm, fill_cs, stroke_cs = stack.pop()
        elif op == "cm" and len(ops) >= 6 and all(isinstance(x, float) for x in ops[-6:]):
            ctm = mat_mul(tuple(ops[-6:]), ctm)
        elif op == "BT":
            st["bt"] += 1
        elif op in ("Tj", "TJ", "'", '"'):
            st["text_ops"] += 1
        elif op in ("rg", "RG"):
            st["rgb"] += 1
            if op == "rg":
                fill_cs = "RGB"
            else:
                stroke_cs = "RGB"
        elif op in ("g", "G"):
            st["gray"] += 1
            if op == "g":
                fill_cs = "GRAY"
            else:
                stroke_cs = "GRAY"
        elif op in ("k", "K"):
            st["cmyk_direct"] += 1
            if op == "k":
                fill_cs = "CMYK"
            else:
                stroke_cs = "CMYK"
            if len(nums) >= 4:
                st["colors"].append(tuple(nums[-4:]))
        elif op in ("sc", "scn", "SC", "SCN"):
            cur = fill_cs if op in ("sc", "scn") else stroke_cs
            # 패턴 이름이 붙은 scn은 숫자 4개가 안 나온다. CMYK 공간에서 숫자 4개일 때만 센다
            if cur == "CMYK" and len(nums) == 4:
                st["cmyk_scn"] += 1
                st["colors"].append(tuple(nums))
        elif op in ("cs", "CS"):
            name = ops[-1] if ops and isinstance(ops[-1], PName) else None
            if name is not None:
                if name in csmap:
                    fam = cs_family(doc, csmap[name])
                else:
                    fam = cs_family(doc, name)
                st["cs"].append(fam)
                if op == "cs":
                    fill_cs = fam[0]
                else:
                    stroke_cs = fam[0]
        elif op == "gs":
            name = ops[-1] if ops and isinstance(ops[-1], PName) else None
            if name is not None and name in gsmap:
                check_gs(doc, gsmap[name], str(name), st)
        elif op == "sh":
            st["shading"] += 1
        elif op == "BI":
            st["inline"] += 1
        elif op == "Do":
            name = ops[-1] if ops and isinstance(ops[-1], PName) else None
            ref = xomap.get(name) if name is not None else None
            if isinstance(ref, Ref):
                sd, sb = doc.stream_of(ref)
                if sd is not None:
                    sub = doc.res(sd.get("Subtype"))
                    if sub == PName("Image"):
                        w = doc.res(sd.get("Width")) or 0
                        h = doc.res(sd.get("Height")) or 0
                        fam, label = cs_family(doc, sd.get("ColorSpace")) if "ColorSpace" in sd else ("OTHER", "없음")
                        filt = doc.res(sd.get("Filter"))
                        filt = [str(doc.res(x)) for x in (filt if isinstance(filt, list) else [filt]) if x is not None]
                        st["placements"].append({
                            "name": str(name), "w": w, "h": h, "cs": label, "fam": fam,
                            "filter": filt, "decode": doc.res(sd.get("Decode")),
                            "smask":("SMask" in sd and doc.res(sd["SMask"]) != PName("None")),
                            "dpi": image_dpi(w, h, ctm) if w and h else None,
                        })
                    elif sub == PName("Form"):
                        fres = sd.get("Resources")
                        mtx = doc.res(sd.get("Matrix"))
                        fctm = mat_mul(tuple(mtx), ctm) if isinstance(mtx, list) and len(mtx) == 6 else ctm
                        if sb is not None:
                            analyze(doc, sb, fres if fres is not None else res, fctm, depth + 1, st)
        ops = []
    return st


# ---------- 전체 검사와 보고 ----------

class Report(object):
    def __init__(self):
        self.lines = []
        self.counts = {"PASS": 0, "WARN": 0, "FAIL": 0, "INFO": 0}

    def add(self, level, msg):
        self.counts[level] += 1
        self.lines.append("[%s] %s" % (level, msg))


def global_scan(doc, rep):
    font_objs, smask_objs, group_objs, transp_objs, blend_objs = [], [], [], [], []
    images = []
    for num, (val, _) in sorted(doc.objs.items()):
        if not isinstance(val, dict):
            continue
        if doc.res(val.get("Type")) == PName("Font"):
            font_objs.append(num)
        if "SMask" in val and doc.res(val["SMask"]) != PName("None"):
            smask_objs.append(num)
        if "SMaskInData" in val:
            smask_objs.append(num)
        if "Group" in val:
            g = doc.res(val["Group"])
            if isinstance(g, dict) and doc.res(g.get("S")) == PName("Transparency"):
                group_objs.append(num)
        for key in ("CA", "ca"):
            if key in val:
                v = doc.res(val[key])
                if isinstance(v, (int, float)) and v < 1:
                    transp_objs.append(num)
        if "BM" in val:
            bm = doc.res(val["BM"])
            names = bm if isinstance(bm, list) else [bm]
            if any(str(doc.res(x)) not in ("Normal", "Compatible") for x in names):
                blend_objs.append(num)
        if doc.res(val.get("Subtype")) == PName("Image"):
            images.append(num)

    if font_objs:
        rep.add("FAIL", "글꼴 객체 %d개 (Type Font, 객체 번호 %s). 글자는 글리프 경로여야 한다" % (len(font_objs), font_objs[:5]))
    else:
        rep.add("PASS", "글꼴 객체 없음")
    if smask_objs:
        rep.add("FAIL", "SMask 또는 SMaskInData %d곳 (객체 %s). 투명도 흔적" % (len(smask_objs), smask_objs[:5]))
    else:
        rep.add("PASS", "SMask 없음")
    if transp_objs:
        rep.add("FAIL", "투명도 1 미만 (CA/ca) %d곳 (객체 %s)" % (len(transp_objs), transp_objs[:5]))
    else:
        rep.add("PASS", "CA/ca 1 미만 없음")
    if blend_objs:
        rep.add("FAIL", "블렌드 모드 Normal 아님 %d곳 (객체 %s)" % (len(blend_objs), blend_objs[:5]))
    if group_objs:
        rep.add("FAIL", "투명 그룹 /Group(S=Transparency) %d곳 (객체 %s)" % (len(group_objs), group_objs[:5]))
    return images


def page_report(doc, rep, idx, page, inh, st_total, expected_mm, tol):
    box = doc.res(page.get("MediaBox", inh.get("MediaBox")))
    if not isinstance(box, list) or len(box) != 4:
        rep.add("FAIL", "쪽 %d: MediaBox를 읽지 못함" % idx)
        return
    vals = [float(doc.res(x)) for x in box]
    w_mm = abs(vals[2] - vals[0]) * 25.4 / 72.0
    h_mm = abs(vals[3] - vals[1]) * 25.4 / 72.0
    rot = doc.res(page.get("Rotate", inh.get("Rotate", 0))) or 0
    if int(rot) % 180 == 90:
        w_mm, h_mm = h_mm, w_mm
    ew, eh = expected_mm
    ok = abs(w_mm - ew) <= tol and abs(h_mm - eh) <= tol
    rep.add("PASS" if ok else "FAIL", "쪽 %d: MediaBox %.2f x %.2f mm (기대 %g x %g, 허용 %g)" % (idx, w_mm, h_mm, ew, eh, tol))
    for key in ("TrimBox", "BleedBox"):
        b = doc.res(page.get(key))
        rep.add("INFO", "쪽 %d: %s %s" % (idx, key, "있음" if b else "없음"))

    res = doc.res(page.get("Resources", inh.get("Resources"))) or {}
    res = res if isinstance(res, dict) else {}
    fonts = doc.res(res.get("Font")) or {}
    if fonts:
        names = []
        for k, v in fonts.items():
            fd = doc.res(v)
            names.append("%s(%s)" % (k, doc.res(fd.get("BaseFont")) if isinstance(fd, dict) else "?"))
        rep.add("FAIL", "쪽 %d: /Font 리소스 %s" % (idx, ", ".join(names)))

    content = doc.content_bytes(page.get("Contents"))
    st = analyze(doc, content, res, (1, 0, 0, 1, 0, 0), 0, new_stats())
    for k, label in (("bt", "BT 블록"), ("text_ops", "Tj/TJ 연산자")):
        if st[k]:
            rep.add("FAIL", "쪽 %d: 텍스트 %s %d회 (글리프 경로여야 함)" % (idx, label, st[k]))
    for issue in st["gs_issues"]:
        rep.add("FAIL", "쪽 %d: 투명 설정 %s" % (idx, issue))
    if st["shading"]:
        rep.add("WARN", "쪽 %d: 셰이딩 %d회 (그라데이션, 인쇄소 확인)" % (idx, st["shading"]))
    if st["inline"]:
        rep.add("WARN", "쪽 %d: 인라인 이미지 %d개 (검사 제한)" % (idx, st["inline"]))
    if st["rgb"]:
        rep.add("WARN", "쪽 %d: RGB 색 연산 %d회 (DeviceRGB)" % (idx, st["rgb"]))
    if st["gray"]:
        rep.add("WARN", "쪽 %d: 회색 연산 %d회 (DeviceGray, K100 기준 확인)" % (idx, st["gray"]))
    for fam, label in st["cs"]:
        if fam != "CMYK":
            rep.add("WARN", "쪽 %d: 색 공간 %s (CMYK 아님)" % (idx, label))
    if st["cmyk_direct"] or st["cmyk_scn"] or any(f == "CMYK" for f, _ in st["cs"]):
        rep.add("INFO", "쪽 %d: CMYK 색 연산 k/K %d회, sc/scn 4값 %d회, 색 공간 %s" % (
            idx, st["cmyk_direct"], st["cmyk_scn"], sorted(set(l for _, l in st["cs"])) or "직접"))
    # 색 값 분류: K100은 PASS, 진한 네 색 섞임은 WARN(검정 글자는 K100이어야 함), 나머지는 INFO
    groups = {}
    for v in st["colors"]:
        key = tuple(round(x, 4) for x in v)
        bucket = groups.setdefault(classify_cmyk(key), {})
        bucket[key] = bucket.get(key, 0) + 1
    if "K100" in groups:
        rep.add("PASS", "쪽 %d: 검정 K100 (0 0 0 1) %d회" % (idx, sum(groups["K100"].values())))
    if "진한 네 색" in groups:
        vals = groups["진한 네 색"]
        shown = ", ".join("%s %d회" % (fmt_cmyk(v), n) for v, n in sorted(vals.items(), key=lambda t: -t[1])[:4])
        rep.add("WARN", "쪽 %d: 네 색 섞인 진한 색 %d회 %s. 검정 글자라면 K100으로 바꿔야 한다(리치 블랙 금지)" % (
            idx, sum(vals.values()), shown))
    if "K 계열 tint" in groups:
        vals = groups["K 계열 tint"]
        rep.add("INFO", "쪽 %d: K 계열 tint %d회 %s" % (idx, sum(vals.values()), ", ".join(fmt_cmyk(v) for v in sorted(vals)[:4])))
    if "CMYK 혼합" in groups:
        vals = groups["CMYK 혼합"]
        rep.add("INFO", "쪽 %d: CMYK 혼합 색 %d회 %s" % (idx, sum(vals.values()), ", ".join(fmt_cmyk(v) for v in sorted(vals)[:5])))
    for p in st["placements"]:
        if p["fam"] != "CMYK":
            rep.add("WARN", "쪽 %d: 이미지 %s 색 공간 %s (CMYK 아님)" % (idx, p["name"], p["cs"]))
        if p["smask"]:
            rep.add("FAIL", "쪽 %d: 이미지 %s에 SMask" % (idx, p["name"]))
        d = p["dpi"]
        fl = "/".join(p["filter"]) or "없음"
        if d is None:
            rep.add("WARN", "쪽 %d: 이미지 %s 배치 크기를 못 읽음" % (idx, p["name"]))
        elif d < DPI_FAIL:
            rep.add("FAIL", "쪽 %d: 이미지 %s 실효 %.0f dpi (%dx%d px)" % (idx, p["name"], d, p["w"], p["h"]))
        elif d < DPI_WARN:
            rep.add("WARN", "쪽 %d: 이미지 %s 실효 %.0f dpi (300 기대, %dx%d px)" % (idx, p["name"], d, p["w"], p["h"]))
        else:
            rep.add("PASS", "쪽 %d: 이미지 %s 실효 %.0f dpi (%dx%d px, %s, 필터 %s)" % (idx, p["name"], d, p["w"], p["h"], p["cs"], fl))
        if "DCTDecode" in p["filter"] and p["fam"] == "CMYK":
            rep.add("INFO", "쪽 %d: 이미지 %s JPEG CMYK, Decode %s (Adobe 반전 보정 확인용)" % (
                idx, p["name"], p["decode"] if p["decode"] is not None else "없음"))
    st_total["placements"] += st["placements"]


def main():
    ap = argparse.ArgumentParser(description="또 한 살 인쇄 PDF 구조 검사")
    ap.add_argument("pdf", help="검사할 PDF 경로")
    ap.add_argument("--pages", type=int, default=14, help="기대 쪽수 (0이면 검사 안 함, 기본 14)")
    ap.add_argument("--size-mm", default="214x301", help="기대 쪽 크기 WxH mm (기본 214x301, A4 + 재단 2mm)")
    ap.add_argument("--tol-mm", type=float, default=0.5, help="크기 허용 오차 mm (기본 0.5)")
    args = ap.parse_args()

    if not os.path.isfile(args.pdf):
        print("[FAIL] 파일이 없다: %s" % args.pdf)
        return 2
    try:
        ew, eh = [float(x) for x in args.size_mm.lower().split("x")]
    except ValueError:
        print("[FAIL] --size-mm 형식은 214x301")
        return 2

    with open(args.pdf, "rb") as f:
        data = f.read()
    rep = Report()
    rep.add("INFO", "파일: %s" % os.path.abspath(args.pdf))
    rep.add("INFO", "파일 크기: %.2f MB (%d 바이트)" % (len(data) / 1048576.0, len(data)))
    if len(data) > SIZE_WARN_MB * 1048576:
        rep.add("WARN", "파일 크기 %.1f MB가 %d MB를 넘는다. 인쇄소 업로드와 용량을 확인" % (len(data) / 1048576.0, SIZE_WARN_MB))
    hm = re.search(rb"%PDF-(\d\.\d)", data[:1024])
    if not hm:
        rep.add("FAIL", "PDF 헤더 없음")
    else:
        rep.add("INFO", "PDF 버전: %s" % hm.group(1).decode())
    if re.search(rb"/Encrypt\b", data):
        rep.add("FAIL", "암호화 흔적(/Encrypt). 이 검사는 암호화 PDF를 읽지 못한다")

    try:
        doc = Doc(data)
    except Exception as e:  # 손상 파일
        rep.add("FAIL", "PDF 구조를 읽지 못함: %s" % e)
        return finish(rep)

    images = global_scan(doc, rep)
    pages = doc.pages()
    rep.add("PASS" if (args.pages == 0 or len(pages) == args.pages) else "FAIL",
            "쪽수 %d (기대 %d)" % (len(pages), args.pages))
    if not pages:
        rep.add("FAIL", "쪽을 하나도 찾지 못함")
        return finish(rep)

    total = {"placements": []}
    for idx, (page, inh) in enumerate(pages, 1):
        page_report(doc, rep, idx, page, inh, total, (ew, eh), args.tol_mm)

    fams = {}
    for num in images:
        val = doc.objs[num][0]
        if "ColorSpace" in val:
            fam, label = cs_family(doc, val["ColorSpace"])
        else:
            fam, label = "OTHER", "없음"
        fams.setdefault(label, 0)
        fams[label] += 1
    rep.add("INFO", "이미지 객체 %d개, 색 공간별: %s" % (len(images), ", ".join("%s %d" % (k, v) for k, v in sorted(fams.items())) or "없음"))
    total_img = 0
    for num in images:
        val, raw = doc.objs[num]
        filt = doc.res(val.get("Filter"))
        filt = [str(doc.res(x)) for x in (filt if isinstance(filt, list) else [filt]) if x is not None]
        nbytes = len(raw) if raw is not None else 0
        total_img += nbytes
        w, h = doc.res(val.get("Width")), doc.res(val.get("Height"))
        rep.add("INFO", "이미지 객체 %d: %sx%s, 필터 %s, 데이터 %.2f MB" % (
            num, w, h, "/".join(filt) or "없음", nbytes / 1048576.0))
    rep.add("INFO", "이미지 데이터 합계 %.2f MB (파일의 %d%%)" % (total_img / 1048576.0, 100 * total_img // max(1, len(data))))
    return finish(rep)


def finish(rep):
    for line in rep.lines:
        print(line)
    c = rep.counts
    verdict = "FAIL" if c["FAIL"] else ("WARN" if c["WARN"] else "PASS")
    print("---")
    print("종합 %s (PASS %d, WARN %d, FAIL %d, INFO %d)" % (verdict, c["PASS"], c["WARN"], c["FAIL"], c["INFO"]))
    return 1 if c["FAIL"] else 0


if __name__ == "__main__":
    sys.exit(main())
