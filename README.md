# Blog Docker

Prosta aplikacja blogowa uruchamiana jednym poleceniem `docker compose`. Składa się z frontendu (statyczna strona), reverse proxy Nginx, backendu REST API (Node.js / Express), bazy PostgreSQL, cache w Redis oraz opcjonalnego panelu Adminer do podglądu bazy.

## Diagram architektury

```mermaid
flowchart LR
    U([Przeglądarka]) -->|port 80| N

    subgraph FE[Sieć frontend]
        N[nginx<br/>nginx:alpine]
    end

    subgraph BE[Sieć backend - internal]
        B[backend<br/>Express :5000]
        D[(db<br/>postgres:16-alpine)]
        C[(cache<br/>redis:7-alpine)]
    end

    A[adminer<br/>profil debug]

    N -->|/api/, /health| B
    B -->|SQL| D
    B -->|cache posts| C
    A -->|SQL| D
    U2([Przeglądarka]) -->|port 8080| A
    V[(wolumen db-data)] --- D
    I[db-init/init.sql] -.->|start bazy| D
```

## Wymagania

- Docker Desktop z Docker Compose v2 (polecenie `docker compose`)
- Wolny port 80 (oraz 8080 dla trybu debug)
- Plik `.env` w katalogu projektu (opis niżej)

## Instrukcja uruchomienia

1. Utwórz plik `.env` w katalogu głównym projektu:

```text
DB_PASSWORD=<HASŁO>
DB_NAME=blog
DB_USER=postgres
```

2. Zbuduj i uruchom aplikację:

```powershell
docker compose up -d --build
docker compose ps
```

3. Otwórz stronę: http://localhost

4. Zatrzymanie:

```powershell
docker compose down      # usuwa kontenery, dane w wolumenie db-data zostają
docker compose down -v   # usuwa także wolumen z danymi
```

### Tryb debug (Adminer)

```powershell
docker compose --profile debug up -d
```

Panel jest pod adresem http://localhost:8080. Dane logowania: System `PostgreSQL`, Server `db`, User z `DB_USER`, hasło z `DB_PASSWORD`, Database z `DB_NAME`.

## Dostępne endpointy

Wszystkie przez Nginx na porcie 80.

| Metoda | Ścieżka | Opis |
|---|---|---|
| GET | `/` | Strona główna (frontend) |
| GET | `/api/posts` | Lista postów; pole `source` mówi, czy dane pochodzą z `cache` czy z `database` (cache trwa 60 s) |
| POST | `/api/posts` | Dodanie posta, ciało JSON: `{"title": "...", "content": "..."}`; unieważnia cache |
| GET | `/health` | Stan backendu: `{"status": "ok"}` |

## Zmienne środowiskowe

| Zmienna | Gdzie ustawiana | Opis |
|---|---|---|
| `DB_NAME` | `.env` | Nazwa bazy danych (domyślnie `blog`) |
| `DB_USER` | `.env` | Użytkownik bazy (domyślnie `postgres`) |
| `DB_PASSWORD` | `.env` | Hasło do bazy (nie umieszczać w repozytorium) |
| `DB_HOST` | `docker-compose.yaml` | Adres bazy dla backendu (`db`) |
| `REDIS_HOST` | `docker-compose.yaml` | Adres Redisa dla backendu (`cache`) |

## Struktura projektu

```text
blog-app/
├── backend/        # API Express (server.js, package.json, Dockerfile)
├── frontend/       # index.html
├── nginx/          # default.conf (reverse proxy)
├── db-init/        # init.sql (tabela posts i dane startowe)
├── docker-compose.yaml
└── .env
```