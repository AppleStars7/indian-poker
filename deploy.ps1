# 인디언 포커 배포 스크립트 (Windows PowerShell)

Write-Host "🎴 인디언 포커 배포 스크립트" -ForegroundColor Cyan
Write-Host "==============================" -ForegroundColor Cyan
Write-Host ""

# Git 저장소 확인
if (!(Test-Path -Path ".git")) {
    Write-Host "📦 Git 저장소 초기화..." -ForegroundColor Yellow
    git init
    git add .
    git commit -m "인디언 포커 게임 초기 버전"
    Write-Host "✅ Git 저장소 생성 완료!" -ForegroundColor Green
    Write-Host ""
    Write-Host "다음 단계:" -ForegroundColor Yellow
    Write-Host "1. GitHub에서 새 저장소 생성: https://github.com/new"
    Write-Host "2. 다음 명령어 실행:"
    Write-Host "   git remote add origin https://github.com/YOUR_USERNAME/indian-poker.git"
    Write-Host "   git branch -M main"
    Write-Host "   git push -u origin main"
    Write-Host ""
} else {
    Write-Host "✅ Git 저장소가 이미 존재합니다." -ForegroundColor Green
    Write-Host ""
}

# 배포 옵션 선택
Write-Host "배포 방법을 선택하세요:" -ForegroundColor Cyan
Write-Host "1) Render (무료, 추천)"
Write-Host "2) Railway (무료)"
Write-Host "3) Fly.io (무료)"
Write-Host "4) Docker 빌드"
Write-Host "5) GitHub에 푸시"
Write-Host ""
$choice = Read-Host "선택 (1-5)"

switch ($choice) {
    "1" {
        Write-Host ""
        Write-Host "🚀 Render 배포 가이드:" -ForegroundColor Green
        Write-Host "1. https://render.com 접속"
        Write-Host "2. GitHub 계정으로 로그인"
        Write-Host "3. 'New +' → 'Web Service' 클릭"
        Write-Host "4. 저장소 선택 및 자동 배포"
        Write-Host ""
        Write-Host "render.yaml 파일이 이미 설정되어 있습니다!" -ForegroundColor Yellow
        
        # 브라우저에서 Render 열기
        $openBrowser = Read-Host "Render 웹사이트를 여시겠습니까? (Y/N)"
        if ($openBrowser -eq "Y" -or $openBrowser -eq "y") {
            Start-Process "https://render.com"
        }
    }
    "2" {
        Write-Host ""
        Write-Host "🚀 Railway 배포 가이드:" -ForegroundColor Green
        Write-Host "1. https://railway.app 접속"
        Write-Host "2. 'Start a New Project' 클릭"
        Write-Host "3. 'Deploy from GitHub repo' 선택"
        Write-Host "4. 저장소 선택 및 자동 배포"
        
        # 브라우저에서 Railway 열기
        $openBrowser = Read-Host "Railway 웹사이트를 여시겠습니까? (Y/N)"
        if ($openBrowser -eq "Y" -or $openBrowser -eq "y") {
            Start-Process "https://railway.app"
        }
    }
    "3" {
        Write-Host ""
        Write-Host "🚀 Fly.io 배포 중..." -ForegroundColor Green
        
        # Fly CLI 확인
        $flyInstalled = Get-Command fly -ErrorAction SilentlyContinue
        if (!$flyInstalled) {
            Write-Host "❌ Fly CLI가 설치되지 않았습니다." -ForegroundColor Red
            Write-Host "설치하시겠습니까? (Y/N)"
            $install = Read-Host
            if ($install -eq "Y" -or $install -eq "y") {
                powershell -Command "iwr https://fly.io/install.ps1 -useb | iex"
                Write-Host "설치 후 다시 실행해주세요." -ForegroundColor Yellow
            }
            exit
        }
        
        fly launch
    }
    "4" {
        Write-Host ""
        Write-Host "🐳 Docker 이미지 빌드 중..." -ForegroundColor Green
        
        # Docker 확인
        $dockerInstalled = Get-Command docker -ErrorAction SilentlyContinue
        if (!$dockerInstalled) {
            Write-Host "❌ Docker가 설치되지 않았습니다." -ForegroundColor Red
            Write-Host "Docker Desktop을 설치하세요: https://www.docker.com/products/docker-desktop"
            exit
        }
        
        docker build -t indian-poker .
        Write-Host "✅ Docker 이미지 빌드 완료!" -ForegroundColor Green
        Write-Host ""
        Write-Host "실행 명령어:"
        Write-Host "docker run -d -p 3000:3000 --name indian-poker-app indian-poker" -ForegroundColor Yellow
        
        $runNow = Read-Host "지금 Docker 컨테이너를 실행하시겠습니까? (Y/N)"
        if ($runNow -eq "Y" -or $runNow -eq "y") {
            docker run -d -p 3000:3000 --name indian-poker-app indian-poker
            Write-Host "✅ 서버 실행 완료! http://localhost:3000 에서 확인하세요." -ForegroundColor Green
            Start-Process "http://localhost:3000"
        }
    }
    "5" {
        Write-Host ""
        Write-Host "📤 GitHub에 푸시 중..." -ForegroundColor Green
        
        $currentBranch = git rev-parse --abbrev-ref HEAD
        
        try {
            git add .
            $commitMsg = Read-Host "커밋 메시지를 입력하세요 (엔터: 기본 메시지)"
            if ([string]::IsNullOrWhiteSpace($commitMsg)) {
                $commitMsg = "게임 업데이트 - $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
            }
            git commit -m "$commitMsg"
            git push origin $currentBranch
            Write-Host "✅ GitHub 푸시 완료!" -ForegroundColor Green
        } catch {
            Write-Host "❌ 푸시 실패. Git 원격 저장소가 설정되어 있는지 확인하세요." -ForegroundColor Red
            Write-Host "설정 명령어:" -ForegroundColor Yellow
            Write-Host "git remote add origin https://github.com/YOUR_USERNAME/indian-poker.git"
        }
    }
    default {
        Write-Host "❌ 잘못된 선택입니다." -ForegroundColor Red
        exit
    }
}

Write-Host ""
Write-Host "✅ 완료!" -ForegroundColor Green
Write-Host "자세한 내용은 배포가이드.md를 참고하세요." -ForegroundColor Cyan
Write-Host ""

# 배포가이드 열기
$openGuide = Read-Host "배포가이드.md를 여시겠습니까? (Y/N)"
if ($openGuide -eq "Y" -or $openGuide -eq "y") {
    notepad "배포가이드.md"
}

