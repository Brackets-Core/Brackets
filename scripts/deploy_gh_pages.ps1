<#
.SYNOPSIS
    Despliega los estáticos de la PWA Brackets Web Hub desde `web/static/` a la rama `gh-pages`.

.DESCRIPTION
    Automatiza el flujo descrito en docs/HANDOFF_PWA.md:
    1. Opcionalmente sincroniza la versión (`-SyncVersion <semver>`) en `version.py`, `web/static/app.js`, `web/static/index.html` y `web/static/sw.js`.
    2. Valida que `APP_PWA_VERSION` (`app.js`), `appVersionBadge` (`index.html`) y `CACHE_NAME` (`sw.js`) coincidan entre sí.
    3. Valida que `CACHE_NAME` en `web/static/sw.js` sea distinto al publicado en `gh-pages:sw.js`.
    4. Verifica que el repositorio esté limpio antes de cambiar de rama.
    5. Copia los 8 archivos estáticos a una carpeta temporal, actualiza `gh-pages` y crea el commit (y push si se indica `-Push`).
    6. Vuelve siempre a la rama original y elimina la carpeta temporal.

.PARAMETER Push
    Si se especifica, ejecuta `git push origin gh-pages` tras crear el commit.

.PARAMETER AllowSameCache
    Permite desplegar aunque `CACHE_NAME` en `sw.js` coincida con el de `gh-pages`.

.PARAMETER DryRun
    Valida precondiciones, consistencia de versiones, compara `CACHE_NAME` y lista los archivos sin modificar ficheros ni cambiar de rama.

.PARAMETER SyncVersion
    Versión semver opcional (ej: `2.2.0` o `v2.2.0`) para sincronizar `version.py`, `web/static/app.js`, `web/static/index.html` y `web/static/sw.js` antes de validar.
#>
[CmdletBinding()]
param(
    [switch]$Push,
    [switch]$AllowSameCache,
    [switch]$DryRun,
    [string]$SyncVersion
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$StaticDir = Join-Path $RepoRoot "web\static"
$VersionPyPath = Join-Path $RepoRoot "version.py"

$StaticAssets = @(
    "index.html",
    "style.css",
    "app.js",
    "github_adapter.js",
    "js\task_utils.js",
    "js\visual_settings.js",
    "js\autocomplete.js",
    "js\project_view.js",
    "sw.js",
    "manifest.webmanifest",
    "icon-192.svg",
    "icon-512.svg"
)

function Get-SwCacheName {
    param([string]$Content)
    $match = [regex]::Match($Content, "CACHE_NAME\s*=\s*['""]([^'""]+)['""]")
    if (-not $match.Success) {
        return $null
    }
    return $match.Groups[1].Value
}

function Get-SemverFromValue {
    param([string]$RawValue)
    if (-not $RawValue) {
        return $null
    }
    $match = [regex]::Match($RawValue.Trim(), "v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$")
    if (-not $match.Success) {
        return $null
    }
    return $match.Groups[1].Value
}

function Get-AppJsVersion {
    param([string]$Content)
    $match = [regex]::Match($Content, "APP_PWA_VERSION\s*=\s*['""]([^'""]+)['""]")
    if (-not $match.Success) {
        return $null
    }
    return $match.Groups[1].Value
}

function Get-IndexHtmlVersion {
    param([string]$Content)
    $match = [regex]::Match($Content, "id=['""]appVersionBadge['""][^>]*>\s*([^<\s]+)\s*<")
    if (-not $match.Success) {
        return $null
    }
    return $match.Groups[1].Value
}

function Get-VersionPyVersion {
    param([string]$Content)
    $match = [regex]::Match($Content, "(?m)^VERSION\s*=\s*['""]([^'""]+)['""]")
    if (-not $match.Success) {
        return $null
    }
    return $match.Groups[1].Value
}

function Write-Utf8NoBom {
    param(
        [string]$Path,
        [string]$Content
    )
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, $Content, $utf8NoBom)
}

function Update-PatternInFile {
    param(
        [string]$Path,
        [string]$Pattern,
        [string]$Replacement,
        [string]$Label
    )
    $content = Get-Content -Path $Path -Raw -Encoding UTF8
    if (-not [regex]::IsMatch($content, $Pattern)) {
        throw "No se encontró el marcador de versión ($Label) en $Path."
    }
    $updated = [regex]::Replace($content, $Pattern, $Replacement, 1)
    Write-Utf8NoBom -Path $Path -Content $updated
}

Push-Location $RepoRoot
try {
    $OriginalBranch = (git rev-parse --abbrev-ref HEAD).Trim()
    if (-not $OriginalBranch) {
        throw "No se pudo determinar la rama actual."
    }

    # 1. Verificar que existen todos los estáticos esperados
    foreach ($asset in $StaticAssets) {
        $fullPath = Join-Path $StaticDir $asset
        if (-not (Test-Path $fullPath)) {
            throw "Falta el archivo estático requerido: $fullPath"
        }
    }

    $AppJsPath = Join-Path $StaticDir "app.js"
    $IndexHtmlPath = Join-Path $StaticDir "index.html"
    $SwJsPath = Join-Path $StaticDir "sw.js"

    # 2. Sincronizar versión única si se indicó -SyncVersion
    $TargetSemver = $null
    if (-not [string]::IsNullOrWhiteSpace($SyncVersion)) {
        $normalizedInput = $SyncVersion.Trim() -replace "^[vV]", ""
        if ($normalizedInput -notmatch "^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$") {
            throw "Valor inválido para -SyncVersion ('$SyncVersion'). Usa formato semver (ej: 2.2.0 o v2.2.0)."
        }
        $TargetSemver = $normalizedInput

        if ($DryRun) {
            Write-Host "[DryRun] Se sincronizaría la versión a v$TargetSemver en: version.py, web/static/app.js, web/static/index.html y web/static/sw.js." -ForegroundColor Cyan
        }
        else {
            if (-not (Test-Path $VersionPyPath)) {
                throw "No se encontró version.py en $VersionPyPath."
            }
            Update-PatternInFile -Path $VersionPyPath `
                -Pattern "(?m)^(VERSION\s*=\s*['""])[^'""]+(['""])" `
                -Replacement ('${1}' + $TargetSemver + '${2}') `
                -Label "VERSION"
            Update-PatternInFile -Path $AppJsPath `
                -Pattern "(APP_PWA_VERSION\s*=\s*['""])[^'""]+(['""])" `
                -Replacement ('${1}v' + $TargetSemver + '${2}') `
                -Label "APP_PWA_VERSION"
            Update-PatternInFile -Path $IndexHtmlPath `
                -Pattern "(id=['""]appVersionBadge['""][^>]*>\s*)[^<\s]+(\s*<)" `
                -Replacement ('${1}v' + $TargetSemver + '${2}') `
                -Label "appVersionBadge"
            Update-PatternInFile -Path $SwJsPath `
                -Pattern "(CACHE_NAME\s*=\s*['""][^'""]*-)v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(['""])" `
                -Replacement ('${1}v' + $TargetSemver + '${2}') `
                -Label "CACHE_NAME"

            Write-Host "Versiones sincronizadas a v$TargetSemver en version.py, app.js, index.html y sw.js." -ForegroundColor Green
        }
    }

    # 3. Validar consistencia de versiones entre app.js, index.html y sw.js
    $LocalAppJsContent = Get-Content -Path $AppJsPath -Raw -Encoding UTF8
    $LocalIndexHtmlContent = Get-Content -Path $IndexHtmlPath -Raw -Encoding UTF8
    $LocalSwContent = Get-Content -Path $SwJsPath -Raw -Encoding UTF8
    $LocalVersionPyContent = if (Test-Path $VersionPyPath) { Get-Content -Path $VersionPyPath -Raw -Encoding UTF8 } else { $null }

    $AppJsRawVersion = Get-AppJsVersion -Content $LocalAppJsContent
    $IndexHtmlRawVersion = Get-IndexHtmlVersion -Content $LocalIndexHtmlContent
    $LocalCacheName = Get-SwCacheName -Content $LocalSwContent
    $VersionPyRaw = if ($LocalVersionPyContent) { Get-VersionPyVersion -Content $LocalVersionPyContent } else { $null }

    if (-not $AppJsRawVersion) {
        throw "No se pudo extraer APP_PWA_VERSION de web/static/app.js."
    }
    if (-not $IndexHtmlRawVersion) {
        throw "No se pudo extraer appVersionBadge de web/static/index.html."
    }
    if (-not $LocalCacheName) {
        throw "No se pudo extraer CACHE_NAME de web/static/sw.js."
    }

    $AppJsSemver = Get-SemverFromValue -RawValue $AppJsRawVersion
    $IndexHtmlSemver = Get-SemverFromValue -RawValue $IndexHtmlRawVersion
    $SwSemver = Get-SemverFromValue -RawValue $LocalCacheName

    if (-not $AppJsSemver -or -not $IndexHtmlSemver -or -not $SwSemver) {
        throw "No se pudo normalizar el semver de los archivos PWA. Detectado: app.js='$AppJsRawVersion', index.html='$IndexHtmlRawVersion', sw.js='$LocalCacheName'."
    }

    if (($AppJsSemver -ne $IndexHtmlSemver) -or ($AppJsSemver -ne $SwSemver)) {
        throw ("Versiones PWA desincronizadas:`n" +
            "  - web/static/app.js     (APP_PWA_VERSION) : $AppJsRawVersion (semver: $AppJsSemver)`n" +
            "  - web/static/index.html (appVersionBadge) : $IndexHtmlRawVersion (semver: $IndexHtmlSemver)`n" +
            "  - web/static/sw.js      (CACHE_NAME)      : $LocalCacheName (semver: $SwSemver)`n" +
            "Sincronízalas ejecutando: .\scripts\deploy_gh_pages.ps1 -SyncVersion <semver>")
    }

    if ($TargetSemver -and -not $DryRun) {
        if ($VersionPyRaw -ne $TargetSemver -or $AppJsSemver -ne $TargetSemver) {
            throw "La sincronización a '$TargetSemver' no dejó todos los archivos alineados (version.py='$VersionPyRaw', PWA='$AppJsSemver')."
        }
    }

    # 4. Validar incremento de CACHE_NAME en sw.js respecto a gh-pages
    $GhPagesSwContent = git show "gh-pages:sw.js" 2>$null
    $GhPagesCacheName = if ($GhPagesSwContent) { Get-SwCacheName -Content ($GhPagesSwContent -join "`n") } else { $null }
    $GhPagesCacheDisplay = if ($GhPagesCacheName) { $GhPagesCacheName } else { "(no encontrado)" }

    Write-Host "Rama origen        : $OriginalBranch"
    Write-Host "Versión PWA        : v$AppJsSemver (app.js / index.html / sw.js sincronizados)"
    if ($VersionPyRaw) {
        Write-Host "Versión version.py : $VersionPyRaw"
    }
    Write-Host "CACHE_NAME local   : $LocalCacheName"
    Write-Host "CACHE_NAME gh-pages: $GhPagesCacheDisplay"

    if ($GhPagesCacheName -and ($LocalCacheName -eq $GhPagesCacheName) -and -not $AllowSameCache) {
        throw "CACHE_NAME ('$LocalCacheName') no se ha incrementado respecto a gh-pages ('$GhPagesCacheName'). Incrementa web/static/sw.js (o usa -SyncVersion <semver>) o pasa -AllowSameCache."
    }

    if ($DryRun) {
        Write-Host "[DryRun] Validación completada. Archivos listos para copiar desde web/static/:" -ForegroundColor Cyan
        $StaticAssets | ForEach-Object { Write-Host "  - $_" }
        return
    }

    # 5. Verificar estado limpio del working tree antes de cambiar de rama
    $dirty = git status --porcelain
    if ($dirty) {
        if ($TargetSemver) {
            throw "Versiones sincronizadas a v$TargetSemver, pero hay cambios sin commitear en '$OriginalBranch'. Haz commit de los archivos actualizados antes de desplegar a gh-pages."
        }
        throw "El repositorio tiene cambios sin commitear. Haz commit o stash antes de desplegar a gh-pages."
    }

    # 6. Copiar estáticos a carpeta temporal
    $TempStage = Join-Path ([System.IO.Path]::GetTempPath()) ("brackets_gh_pages_" + [System.Guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $TempStage | Out-Null

    try {
        foreach ($asset in $StaticAssets) {
            $tempDest = Join-Path $TempStage $asset
            $tempDestDir = Split-Path -Parent $tempDest
            if (-not (Test-Path $tempDestDir)) {
                New-Item -ItemType Directory -Path $tempDestDir -Force | Out-Null
            }
            Copy-Item -Path (Join-Path $StaticDir $asset) -Destination $tempDest -Force
        }

        # 5. Cambiar a gh-pages y sincronizar raíz limpia
        git checkout gh-pages
        if ($LASTEXITCODE -ne 0) {
            throw "Error al cambiar a la rama gh-pages."
        }

        # Eliminar solo archivos trackeados en gh-pages que no formen parte de los estáticos
        # (preserva archivos locales ignorados como .venv/ o vaults.yaml)
        $trackedFiles = git ls-files
        $normalizedStaticAssets = $StaticAssets | ForEach-Object { $_ -replace '\\', '/' }
        foreach ($tracked in $trackedFiles) {
            if ($normalizedStaticAssets -notcontains ($tracked -replace '\\', '/')) {
                $trackedPath = Join-Path $RepoRoot $tracked
                if (Test-Path $trackedPath) {
                    Remove-Item -Path $trackedPath -Force
                }
            }
        }

        $ghJsDir = Join-Path $RepoRoot "js"
        if (Test-Path $ghJsDir) {
            Remove-Item -Path $ghJsDir -Recurse -Force
        }

        foreach ($asset in $StaticAssets) {
            $repoDest = Join-Path $RepoRoot $asset
            $repoDestDir = Split-Path -Parent $repoDest
            if (-not (Test-Path $repoDestDir)) {
                New-Item -ItemType Directory -Path $repoDestDir -Force | Out-Null
            }
            Copy-Item -Path (Join-Path $TempStage $asset) -Destination $repoDest -Force
        }

        # Actualizar borrados de archivos trackeados y añadir solo los estáticos de la PWA
        git add -u
        $gitAddAssets = $StaticAssets | ForEach-Object { $_ -replace '\\', '/' }
        git add -- @gitAddAssets
        $staged = git status --porcelain
        if (-not $staged) {
            Write-Host "No hay cambios respecto a gh-pages." -ForegroundColor Yellow
        }
        else {
            git commit -m "chore(pwa): deploy $LocalCacheName to gh-pages"
            if ($LASTEXITCODE -ne 0) {
                throw "Error al crear el commit en gh-pages."
            }
            Write-Host "Commit creado en gh-pages para $LocalCacheName." -ForegroundColor Green

            if ($Push) {
                git push origin gh-pages
                if ($LASTEXITCODE -ne 0) {
                    throw "Error al hacer push de gh-pages."
                }
                Write-Host "Push a origin/gh-pages completado." -ForegroundColor Green
            }
            else {
                Write-Host "Push omitido (ejecuta con -Push para publicar en origin/gh-pages)." -ForegroundColor Cyan
            }
        }
    }
    finally {
        if (Test-Path $TempStage) {
            Remove-Item -Path $TempStage -Recurse -Force -ErrorAction SilentlyContinue
        }
        $currentBranch = (git rev-parse --abbrev-ref HEAD).Trim()
        if ($currentBranch -ne $OriginalBranch) {
            git checkout $OriginalBranch | Out-Null
        }
    }
}
finally {
    Pop-Location
}
