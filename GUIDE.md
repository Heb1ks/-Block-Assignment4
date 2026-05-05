# Полная инструкция — DAO Governance Assignment 4

## Содержание
1. Что нужно установить
2. Настройка проекта
3. Запуск тестов (Task 1–3)
4. Деплой контрактов (Task 5)
5. Верификация на Etherscan (Task 5)
6. Запуск фронтенда (Task 4)
7. Скриншоты для сдачи
8. Частые ошибки и их решение

---

## 1. Что нужно установить

### Node.js (версия 18 или 20)
Проверить версию: `node --version`

Если не установлен — скачай с https://nodejs.org

### MetaMask (для фронтенда)
Расширение для браузера: https://metamask.io

### Git (опционально, для хранения кода)
Проверить: `git --version`

### Python + Slither (для Task 5 — аудит)
```bash
pip install slither-analyzer
pip install solc-select
solc-select install 0.8.28
solc-select use 0.8.28
```

---

## 2. Настройка проекта

### Шаг 1: Распаковать архив
```bash
unzip "-block.zip" -d dao-project
cd dao-project
```

### Шаг 2: Скопировать файлы из задания
Положи файлы в проект:
- `scripts/deploy.js`   → заменяет старый deploy.js
- `frontend/index.html` → новая папка frontend
- `SECURITY_AUDIT.md`   → в корень проекта

### Шаг 3: Установить зависимости
```bash
npm install
```

Ожидаемый вывод: установка hardhat, openzeppelin, chai, ethers и т.д.
Займёт 1–2 минуты, появится папка `node_modules/`.

### Шаг 4: Скомпилировать контракты
```bash
npx hardhat compile
```

Ожидаемый вывод:
```
Compiled 15 Solidity files successfully (evm target: cancun).
```

Если компиляция прошла — всё готово для тестов.

---

## 3. Запуск тестов (Task 1–3)

### Запустить все тесты сразу
```bash
npx hardhat test
```

### Запустить только конкретный таск

**Task 1 — GovernanceToken (8 тестов):**
```bash
npx hardhat test test/GovernanceToken.test.js
```

**Task 2 — Governor + Timelock (12+ тестов):**
```bash
npx hardhat test test/Governor.test.js
```

**Task 3 — Treasury + Box (end-to-end):**
```bash
npx hardhat test test/Treasury.test.js
```

### Запуск с отчётом по газу
```bash
REPORT_GAS=true npx hardhat test
```

### Что должно получиться
```
  GovernanceToken
    ✓ 1. Correct token distribution
    ✓ 2. Vote delegation
    ✓ 3. Voting power snapshot
    ✓ 4. Token transfer works
    ✓ 5. Token name and symbol
    ✓ 6. Delegation to another address
    ✓ 7. Total supply equals 1 million tokens
    ✓ 8. Permit nonce starts at 0

  MyGovernor
    ✓ ...12+ тестов...

  Task 3: Treasury and Box
    ✓ ...тесты...

  XX passing (Xs)
```

**Для скриншота:** сделай скриншот терминала с зелёными галочками.

---

## 4. Деплой контрактов (Task 5)

Деплоить будем на тестовую сеть **Sepolia** (бесплатный ETH, публичный эксплорер).

### Шаг 1: Получить тестовый ETH
Зайди на кран (faucet):
- https://sepoliafaucet.com
- https://faucet.sepolia.dev

Вставь адрес своего MetaMask кошелька → получи 0.1–0.5 SepoliaETH.

### Шаг 2: Получить RPC URL и API ключи

**Alchemy (бесплатно):**
1. Зарегистрируйся на https://alchemy.com
2. Создай новый App → Network: Ethereum Sepolia
3. Скопируй HTTPS URL вида: `https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY`

**Etherscan API (для верификации):**
1. Зарегистрируйся на https://etherscan.io
2. Account → API Keys → Create New Key
3. Скопируй ключ

### Шаг 3: Создать файл .env
В корне проекта создай файл `.env`:
```
PRIVATE_KEY=0xВАШ_ПРИВАТНЫЙ_КЛЮЧ_METAMASK
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/ВАШ_КЛЮЧ
ETHERSCAN_API_KEY=ВАШ_КЛЮЧ_ETHERSCAN
```

**Как получить приватный ключ MetaMask:**
MetaMask → три точки → Account details → Show private key

⚠️ ВАЖНО: добавь `.env` в `.gitignore` — никогда не публикуй приватный ключ!

### Шаг 4: Обновить hardhat.config.js
Замени содержимое файла:
```javascript
require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

module.exports = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "cancun",
    },
  },
  networks: {
    hardhat: {
      hardfork: "cancun",
      allowUnlimitedContractSize: true,
    },
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [],
    },
  },
  etherscan: {
    apiKey: process.env.ETHERSCAN_API_KEY,
  },
};
```

Установить dotenv:
```bash
npm install dotenv --save-dev
```

### Шаг 5: Запустить деплой
```bash
npx hardhat run scripts/deploy.js --network sepolia
```

Ожидаемый вывод:
```
============================================================
DAO Deployment Script
============================================================
Deployer:  0xВАШ_АДРЕС
Network:   sepolia
Balance:   0.XX ETH

[1/7] Deploying GovernanceToken...
  GovernanceToken deployed → 0xABC...
  Total supply: 1000000.00 GOV

[2/7] Deploying MyTimelockController...
  TimelockController deployed → 0xDEF...

[3/7] Deploying MyGovernor...
  MyGovernor deployed → 0xGHI...

[4/7] Configuring Timelock roles...
  ✓ PROPOSER_ROLE  → Governor
  ✓ CANCELLER_ROLE → Governor
  ✓ EXECUTOR_ROLE  → address(0)
  ✓ DEFAULT_ADMIN_ROLE revoked from deployer

[5/7] Deploying Treasury...
  Treasury deployed → 0xJKL...

[6/7] Deploying Box...
  Box deployed → 0xMNO...

[7/7] Deploying FeeSettings...
  FeeSettings deployed → 0xPQR...

============================================================
POST-DEPLOYMENT VERIFICATION
============================================================
  [✓] Governor has PROPOSER_ROLE on Timelock
  [✓] address(0) has EXECUTOR_ROLE (open)
  [✓] Deployer admin role revoked
  [✓] Treasury owned by Timelock
  [✓] Box owned by Timelock
  [✓] FeeSettings owned by Timelock
  [✓] Timelock delay = 2 days
  [✓] Governor quorum = 4%

✅ Saved to deployment-addresses.json
```

Скрипт создаст файл `deployment-addresses.json` со всеми адресами.
**Сделай скриншот терминала** — это execution log для задания.

---

## 5. Верификация контрактов на Etherscan (Task 5)

После деплоя скрипт выведет готовые команды верификации. Запускай их по одной:

```bash
npx hardhat verify --network sepolia АДРЕС_ТОКЕНА "0xАДРЕС_ДЕПЛОЕРА" "0xАДРЕС_ДЕПЛОЕРА" "0xАДРЕС_ДЕПЛОЕРА" "0xАДРЕС_ДЕПЛОЕРА"

npx hardhat verify --network sepolia АДРЕС_TIMELOCK 172800 "[]" "[]" "0xАДРЕС_ДЕПЛОЕРА"

npx hardhat verify --network sepolia АДРЕС_GOVERNOR "АДРЕС_ТОКЕНА" "АДРЕС_TIMELOCK"

npx hardhat verify --network sepolia АДРЕС_TREASURY "АДРЕС_TIMELOCK"

npx hardhat verify --network sepolia АДРЕС_BOX "АДРЕС_TIMELOCK"

npx hardhat verify --network sepolia АДРЕС_FEESETTINGS "АДРЕС_TIMELOCK"
```

После верификации зайди на https://sepolia.etherscan.io/address/АДРЕС_КОНТРАКТА
Увидишь зелёную галочку ✓ и вкладку "Contract" с исходным кодом.
**Сделай скриншоты** каждого верифицированного контракта.

---

## 6. Запуск фронтенда (Task 4)

### Шаг 1: Вставить адреса контрактов
Открой `frontend/index.html` в редакторе.
Найди раздел CONFIG в начале `<script>` и вставь адреса из `deployment-addresses.json`:

```javascript
const CONFIG = {
  GOV_TOKEN:  "0xАДРЕС_GOVERNANCE_TOKEN",
  GOVERNOR:   "0xАДРЕС_MY_GOVERNOR",
  TIMELOCK:   "0xАДРЕС_TIMELOCK",
};
```

### Шаг 2: Открыть в браузере
Просто открой файл напрямую или запусти локальный сервер:

**Вариант А — напрямую:**
Дважды кликни на `frontend/index.html` → откроется в браузере.

**Вариант Б — через live-server (рекомендуется):**
```bash
npm install -g live-server
live-server frontend/
```
Откроется http://localhost:8080

### Шаг 3: Подключить MetaMask
1. В MetaMask переключись на сеть **Sepolia**
2. Нажми кнопку **CONNECT WALLET** на странице
3. MetaMask попросит разрешение → подтверди

### Шаг 4: Делегировать голоса
Без делегирования voting power = 0.
1. В разделе DELEGATION оставь поле пустым
2. Нажми **SELF-DELEGATE**
3. Подтверди транзакцию в MetaMask
4. После подтверждения обновится VOTING POWER

### Шаг 5: Отслеживать пропозалы
1. Возьми ID пропозала из тестов или создай через Hardhat console
2. Вставь в поле "ADD PROPOSAL ID" → нажми ADD
3. Появится карточка с состоянием, голосами и кнопками For/Against/Abstain

### Скриншоты для задания:
- Подключённый кошелёк с балансом и voting power
- Транзакция делегирования (в MetaMask или Etherscan)
- Карточка пропозала с результатами голосования
- Транзакция голосования (castVote) на Etherscan

---

## 7. Запуск Slither (для аудита)

```bash
# Из корня проекта
slither . --exclude-dependencies --json slither-output.json
```

Или для конкретного контракта:
```bash
slither contracts/Treasury.sol --exclude-dependencies
slither contracts/GovernanceToken.sol --exclude-dependencies
```

Вывод будет содержать предупреждения — они описаны в SECURITY_AUDIT.md.
**Сделай скриншот** вывода Slither.

---

## 8. Частые ошибки и решения

### Ошибка: "Cannot find module '@openzeppelin/contracts'"
```bash
npm install
```

### Ошибка: "HardhatError: Cannot connect to the network"
Проверь `.env` — правильно ли указан RPC URL и приватный ключ.

### Ошибка: "insufficient funds"
Получи тестовый ETH на кране: https://sepoliafaucet.com

### Ошибка: "Error HH601: hardhat.config.js" при деплое
Убедись что установлен dotenv: `npm install dotenv --save-dev`

### Ошибка верификации: "Already Verified"
Контракт уже верифицирован — это нормально, зайди на Etherscan и сделай скриншот.

### Фронт не видит MetaMask
Убедись что:
1. Расширение MetaMask установлено в браузере
2. Ты на сети Sepolia в MetaMask
3. Файл открыт через `live-server`, а не через `file://` (в Chrome это иногда блокирует)

### Slither не находит solc
```bash
solc-select install 0.8.28
solc-select use 0.8.28
```

---

## Итоговый чеклист

### Task 1 (GovernanceToken)
- [ ] 8 тестов проходят: `npx hardhat test test/GovernanceToken.test.js`
- [ ] Скриншот зелёных тестов

### Task 2 (Governor + Timelock)
- [ ] 12+ тестов проходят: `npx hardhat test test/Governor.test.js`
- [ ] Скриншот зелёных тестов

### Task 3 (Treasury + Box)
- [ ] End-to-end тест проходит: `npx hardhat test test/Treasury.test.js`
- [ ] Скриншот зелёных тестов

### Task 4 (Frontend)
- [ ] Кошелёк подключается
- [ ] Баланс и voting power отображаются
- [ ] Делегирование работает (транзакция на Etherscan)
- [ ] Пропозал добавляется и голосование работает
- [ ] Скриншоты всех функций

### Task 5 (Production Readiness)
- [ ] `deploy.js` запущен, все ✓ в верификации
- [ ] Все 6 контрактов верифицированы на Etherscan (ссылки)
- [ ] `deployment-addresses.json` сохранён
- [ ] Slither запущен, вывод заскриншочен
- [ ] `SECURITY_AUDIT.md` готов
