# Contributing to ArcMail

Thank you for your interest in contributing to **ArcMail**.

## Development Setup

1. Fork and clone the repository.
2. Install Python dependencies:
   ```bash
   pip install -r backend/requirements.txt
   ```
3. Install frontend dependencies:
   ```bash
   cd frontend
   npm install
   ```
4. Start the backend and frontend dev servers in separate terminals:
   ```bash
   python -m uvicorn backend.main:app --reload --port 8000
   ```
   ```bash
   cd frontend && npm run dev
   ```

## Before Opening a Pull Request

- Keep changes focused and modular inside `backend/` or `frontend/src/`.
- Verify the production frontend build succeeds without warnings or errors:
  ```bash
  cd frontend && npm run build
  ```
- Verify the backend integration checks pass:
  ```bash
  python -m backend.test_api
  ```
- Avoid committing generated artifacts (`frontend/dist/`, `node_modules/`, `__pycache__/`).

## Pull Request Guidelines

- Describe the motivation and scope of your change clearly.
- Include steps to reproduce/verify if fixing a bug.
- Respect the project's [Code of Conduct](CODE_OF_CONDUCT.md).
