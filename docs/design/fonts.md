# 또 한 살 글꼴 후보 비교 (2026-12-06)


> **2026-12-28 확정 (Gilbert 승인 "따뜻한 가족 앨범")**
> - 한글 명조는 Gowun Batang Regular 하나만 번들한다. 파일은 KS X 1001 2,350자와 앱 문구 글자로 다시 만든 서브셋(1.39MB, PostScript 이름 `GowunBatang-Regular`)이고, 라이선스는 `assets/fonts/OFL-GowunBatang.txt`다. Bold는 없다.
> - 명조 쓰는 곳: 앱 화면 제목(`font.serif`), 표지 제목, 월 큰 숫자, 영문 월 이름. 날짜, 요일, 라벨, 본문은 Pretendard.
> - 명조 파일이 없으면 그 자리만 고딕으로 대체하고, PDF 경고 문구를 낸다. 에러로 멈추지 않는다. 고딕(Pretendard)은 지금처럼 없으면 멈춘다.
> - 글자 밖 희귀 글자는 CoreText가 시스템 글꼴로 떨어뜨린다. PDF는 글리프 경로라 글꼴 리소스가 남지 않는다.
> - 아래 본문 3절과 6절의 "Bold 파일 확인", "명조 옵션"은 이 블록으로 대체됐다.

Gilbert 피드백: 기본 고딕과 명조(Pretendard, 고운바탕)는 너무 평범하다. 벽걸이 달력용 개성 있는 조합을 찾는다.

비교 목업: `docs/design/mockups/fonts.html` (CDN으로 글꼴을 불러온다. 레포에 글꼴 파일을 넣지 않았다)

## 1. 쓰는 글자와 짝짓기 방식

- 한글: 요일(일월화수목금토), 공휴일 이름, 표지 제목(예: "지우의 2027"), 메모
- 숫자와 영문: 큰 월 숫자(1~12), 영문 월 이름(MAY 2027), 날짜 숫자, 표지 연도
- 한글 글꼴 하나와 숫자, 영문 글꼴 하나를 짝짓는다. 숫자와 영문은 ASCII만 필요해서 용량이 작다.

## 2. 조합 표

용량은 2,350자(KS X 1001 완성형 한글 2,350자 + ASCII 95자 + 가운뎃점, 대시, 따옴표)로 자른 TTF를 `pyftsubset`으로 측정한 값이다. woff2는 괄호 안에 참고로 적었다.

| 기호 | 이름 | 분위기 | 한글 (파일) | 숫자, 영문 | 라이선스 | 한글 용량 TTF (woff2) | 영문 용량 TTF | 번들 합계 |
|---|---|---|---|---|---|---|---|---|
| P | 기준 Pretendard | 현재 기본 고딕 | Pretendard 4웨이트 (OTF) | Pretendard | OFL 1.1 | 1웨이트 357KB (-) | 같은 파일 | 약 1.4MB |
| A | 잡지 에디토리얼 | 굵고 가는 명조 대비, 잡지 표지 | Hahmlet 가변 (wght 400~900) 2.69MB (529KB) | Gloock 44KB | OFL 1.1 | 2.69MB | 44KB | **약 2.74MB** |
| B | 북유럽 미니멀 | 여백 많고 둥근 고딕, 조용하고 따뜻함 | Gowun Dodum 1.19MB (150KB), 400 한 굵기 | Outfit 가변 49KB | OFL 1.1 | 1.19MB | 49KB | **약 1.24MB** |
| C | 따뜻한 손글씨 | 메모지 같은 정감, 선물 카드 느낌 | Gaegu 400 3.09MB (273KB) + 700 2.92MB (473KB) | Fraunces 가변 123KB | OFL 1.1 | 6.01MB (Regular만 3.09MB) | 123KB | **약 6.1MB** (Regular만 약 3.2MB) |
| D | 빈티지 활판 | 옛 활판 인쇄 명조, 클래식 선물용 | Song Myung 400 1.91MB (294KB) | Bodoni Moda 가변 78KB | OFL 1.1 | 1.91MB | 78KB | **약 1.99MB** |
| E | 굵은 포스터 | 굵은 고딕 제목, 벽에서 멀리서도 읽힘 | Do Hyeon 400 678KB (160KB) | Syne 가변 53KB | OFL 1.1 | 678KB | 53KB | **약 0.73MB** |
| F | 둥근 감성 | 둥근 굵은 글자, 아이나 반려동물 사진용 | Jua 400 2.03MB (351KB) | Unbounded 가변 99KB | OFL 1.1 | 2.03MB | 99KB | **약 2.13MB** |
| G | 테크 모던 | 정돈된 고딕, 가장 깔끔함 | IBM Plex Sans KR 400 741KB (226KB) + 500 806KB (266KB) | Space Grotesk 가변 49KB | OFL 1.1 (Reserved Font Name "Plex") | 1.55MB (Regular + Medium) | 49KB | **약 1.6MB** |
| H | 미술관 캡션 | 붓 질감 제목, 전시 도록 느낌 | Kirang Haerang 400 5.08MB (712KB) | Instrument Serif 400 35KB | OFL 1.1 | 5.08MB | 35KB | **약 5.11MB** (본문에 무겁다) |

모든 한글 서브셋은 2,350자 커버리지 누락 0자로 확인했다(fontTools cmap 검사).

### 조합 분위기 한 줄
- A: 잡지 표지처럼 굵고 가는 명조 대비. 숫자가 날카롭다
- B: 여백 많은 둥근 고딕에 기하 산세리프 숫자. 조용하고 따뜻하다
- C: 손으로 쓴 메모 느낌. 숫자는 부드러운 세리프
- D: 활판 인쇄물 같은 명조와 고대비 보도니 숫자. 클래식
- E: 굵은 고딕 제목과 기하 숫자. 벽에서 멀리 보인다
- F: 둥근 굵은 글자와 넓은 숫자. 아이나 반려동물 사진에 어울린다
- G: 정돈된 고딕과 그로테스크 숫자. 깔끔하고 현대적이다
- H: 붓 질감 제목과 가는 세리프 숫자. 전시 도록 느낌

## 3. 라이선스 출처 (원문 확인)

모든 글꼴은 Google Fonts 저장소(`github.com/google/fonts`, `ofl/<글꼴>/OFL.txt`)의 OFL.txt 원문과 METADATA.pb의 `license: "OFL"`로 확인했다. 원문 URL 형식은 `https://raw.githubusercontent.com/google/fonts/main/ofl/<글꼴>/OFL.txt`다.

| 글꼴 | 저작권 표기 (OFL.txt) | Reserved Font Name |
|---|---|---|
| Hahmlet | The Hahmlet Project Authors | 없음 |
| Gowun Dodum | The Gowun Dodum Project Authors | 없음 |
| Song Myung | The SongMyung Project Authors | 없음 |
| Gaegu | The Gaegu Project Authors | 없음 |
| Kirang Haerang | The Kirang Haerang Project Authors | 없음 |
| Do Hyeon | The Do Hyeon Project Authors | 없음 |
| Jua | The Jua Project Authors | 없음 |
| IBM Plex Sans KR | IBM Corp. | "Plex" |
| Gloock | The Gloock Project Authors | 없음 |
| Outfit | The Outfit Project Authors | 없음 |
| Fraunces | The Fraunces Project Authors | 없음 |
| Bodoni Moda | The Bodoni Moda Project Authors | 없음 |
| Syne | The Syne Project Authors | 없음 |
| Unbounded | The Unbounded Project Authors | 없음 |
| Space Grotesk | The Space Grotesk Project Authors | 없음 |
| Instrument Serif | The Instrument Serif Project Authors | 없음 |
| Pretendard | 레포 `assets/fonts/OFL-Pretendard.txt` | 있음 (기존 판단 유지) |

**주의**: IBM Plex Sans KR의 "Plex" 예약 이름은, 서브셋이나 수정본을 앱 안에서 "IBM Plex"라는 이름으로 내보내면 안 된다. 이름을 바꿔 번들하면 된다. 이 조합은 추천 순위에서 보수적으로 본다.

PDF 임베드 판단: OFL FAQ는 문서에 글꼴을 임베드하는 것을 허용하고, 서브셋을 만드는 것도 허용한다. 다만 OFL FAQ 페이지는 이 환경에서 직접 열지 못했다. 최종 확인은 구현 전에 한 번 더 한다.

## 4. 고려하지 않은 후보

- 고운바탕, Pretendard, Noto Sans KR, Noto Serif KR, Nanum Myeongjo, Gothic A1: Gilbert가 기본이라고 뺀 글꼴이다
- Yeseva One: google/fonts 저장소에서 METADATA를 찾지 못해 라이선스를 확인하지 못했다 (제외)
- 마루부리, 서울남산, 한강, 페이퍼로지, 원티드 산스, SUIT, 이사만루, 을유1945, 디필레이아, 리디바탕: 이번 회차에서 라이선스 원문을 확인하지 못했다. 다음 회차에서 확인 후 추가

## 5. 추천 순위 (목업 육안 검토 전 판단)

이 순위는 스펙과 글꼴 성격으로 매긴 1차 판단이다. 목업을 브라우저에서 열어 보고 Gilbert가 최종 고른다.

1. **A. 잡지 에디토리얼 (Hahmlet + Gloock)**. 한글 가변 굵기가 있어 제목과 요일 굵기를 나눌 수 있다. Gloock의 고대비 숫자가 사진 위에 얹힐 때 개성이 있다. 용량은 2.74MB로 적당하다. 단점은 Gloock이 한 굵기뿐이라 날짜 숫자 굵기 조정이 안 된다는 점이다.
2. **D. 빈티지 활판 (Song Myung + Bodoni Moda)**. 선물용 고급감이 가장 강하다. 단점은 Song Myung이 한 굵기이고 용량이 약 2MB라는 점이다. 작은 공휴일 라벨 6.5pt 명조가 읽히는지 목업에서 확인해야 한다.
3. **B. 북유럽 미니멀 (Gowun Dodum + Outfit)**. 용량이 가장 가볍고 현재 레이아웃과 가장 잘 맞는다. 단점은 Gowun Dodum이 한 굵기라 표지 제목을 굵게 할 수 없다는 점이다.

보류: E(굵은 포스터)는 용량이 가장 작지만 Syne 숫자와 Do Hyeon의 톤이 선물용 분위기와 맞는지 불확실하다. C(손글씨)는 6.5pt 요일 라벨을 손글씨로 쓰면 가독성이 떨어질 가능성이 크고, 번들 용량도 6MB로 크다. H(미술관 캡션)는 한글 본문 용량이 5MB를 넘는다.

## 6. 검수 메모

- 목업은 Google Fonts와 jsDelivr 주소로 불러온다. 인터넷이 없으면 시스템 글꼴로 대체되므로 비교가 안 된다.
- 목업 크기는 `--s` 값으로 줄인다(0.30 to 0.60). 실제 크기 비교는 0.60 이상에서 한다.
- 굵기 값은 카드마다 `w`에 적었다. 단일 굵기 글꼴은 400으로 두어 가짜 굵게가 생기지 않도록 했다.
- 목업 확인 항목: 공휴일 라벨 말줄임, 요일 대비, 표지 제목 한글과 연도 숫자 조화, 사진 위가 아니라 흰 종이 위 글자라 사진 대비는 이번 목업 범위 밖이다.
