# TeamRadio

F1 25 / F1 26 텔레메트리 프로그램입니다. 게임이 내보내는 UDP 텔레메트리를 받아 전략 대시보드, 라이브 타이밍, 랩 비교 분석 화면을 브라우저로 보여 주고, 드라이버와 엔지니어가 같은 방에서 같은 화면을 볼 수 있습니다.

## 설치

1. 이 페이지 오른쪽 위 초록색 **Code** 버튼 → **Download ZIP** 으로 받습니다.
2. 압축을 원하는 폴더에 풉니다.
3. `TeamRadio.exe` 를 실행합니다. (Windows 10 / 11, 추가 설치 없음)

처음 쓰는 분은 프로그램을 켠 뒤 전략 화면 오른쪽 위의 **? 사용법** 을 누르세요(트레이 아이콘 우클릭 → **처음 사용법** 도 같습니다). 모든 기능의 자세한 설명은 [MANUAL.md](MANUAL.md) 에 있습니다.

## 업데이트

한 번 설치한 뒤에는 다시 받을 필요가 없습니다. 프로그램을 켤 때 새 버전이 있으면 물어보고, **예**를 누르면 스스로 교체하고 다시 켜집니다. 설정과 저장한 기록은 그대로 남습니다.

트레이(시계 옆) 아이콘 우클릭 → **업데이트 확인** 으로 직접 확인할 수도 있습니다.

## 업데이트 이력

- [CHANGELOG.md](CHANGELOG.md): 버전별로 바뀐 내용을 한 페이지에서 봅니다.
- [Releases](https://github.com/kolly11/f1-teamradio-release/releases): 버전별 설명과 그 버전의 파일을 봅니다. 예전 버전은 해당 버전의 **Source code (zip)** 을 받으면 됩니다(안에 `TeamRadio.exe` 포함).

## 참고

- 다른 집에 있는 엔지니어와 방을 공유하려면 [cloudflared](https://github.com/cloudflare/cloudflared/releases) 의 `cloudflared-windows-amd64.exe` 를 받아 `cloudflared.exe` 로 이름을 바꿔 같은 폴더에 둡니다.
- 처음 실행할 때 Windows 가 "알 수 없는 게시자" 경고를 띄울 수 있습니다. **추가 정보 → 실행** 을 누르면 됩니다.

처음 설치부터 오버레이, 3D 주행 비교까지 한 권으로 묶은 [전체 사용설명서 (PDF)](docs/TeamRadio-manual.pdf)가 있습니다.

**English**: press `EN` in the program window (web screens: the `EN` button in the top bar, `KO` to return). English manual: [docs/TeamRadio-manual-en.pdf](docs/TeamRadio-manual-en.pdf)

오버레이(레이더 · 앞/뒤 차량 · 내 차량 상태 등)는 그림으로 설명한 [오버레이 사용설명서 (PDF)](docs/overlay-guide.pdf)를 보세요.
