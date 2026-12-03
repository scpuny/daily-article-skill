-- 易智码AI 数据结构化 schema（S3）
-- 方言：SQLite；PostgreSQL 迁移只需把 TEXT/INTEGER/REAL 时间戳列换成 TIMESTAMP。
-- 原则：文件是唯一真源，本库是导出投影（只读）；所有拆表保留 raw_json 以便回滚。

-- 1. 文章主表：写作期即存在，与发布/表现解耦
CREATE TABLE IF NOT EXISTS articles (
  article_uid  TEXT PRIMARY KEY,
  write_date   TEXT NOT NULL,
  slug         TEXT NOT NULL,
  title        TEXT NOT NULL,
  subtitle     TEXT,
  summary      TEXT,
  html_path    TEXT NOT NULL UNIQUE,
  md_path      TEXT,
  cover_path   TEXT,
  series       TEXT,
  tags         TEXT,              -- JSON 数组字符串，元素统一为字符串
  created_at   TEXT,
  raw_json     TEXT
);
CREATE INDEX IF NOT EXISTS idx_articles_write_date ON articles(write_date);
CREATE INDEX IF NOT EXISTS idx_articles_series ON articles(series);

-- 2. 发布表：写作期可无行；发表日与写作日彻底分开
CREATE TABLE IF NOT EXISTS article_publications (
  article_uid     TEXT PRIMARY KEY REFERENCES articles(article_uid),
  msgid           TEXT UNIQUE,
  publish_date    TEXT,
  media_id        TEXT,
  url             TEXT,
  thumb_media_id  TEXT,
  original_checked INTEGER DEFAULT 0,
  published_at    TEXT,
  raw_json        TEXT
);

-- 3. 特征台账：写作时的假设，与表现无关
CREATE TABLE IF NOT EXISTS article_features (
  article_uid      TEXT PRIMARY KEY REFERENCES articles(article_uid),
  pillar           TEXT,
  title_pattern    TEXT,
  hook_type        TEXT,
  word_count       INTEGER,
  code_blocks      INTEGER,
  strategy_version TEXT,
  hypothesis       TEXT,
  origin           TEXT,
  recorded_at      TEXT,
  raw_json         TEXT
);

-- 4. 反馈累计值：一指标一列，不再有嵌套
CREATE TABLE IF NOT EXISTS article_feedback (
  article_uid      TEXT PRIMARY KEY REFERENCES articles(article_uid),
  read             INTEGER,
  share            INTEGER,
  fav              INTEGER,
  like_count       INTEGER,
  watch            INTEGER,
  thumb            INTEGER,
  comment          INTEGER,
  follow           INTEGER,
  reward           INTEGER,
  complete_rate    REAL,
  dwell_sec        REAL,
  detail_read      INTEGER,
  detail_share     INTEGER,
  detail_from      TEXT,
  detail_fetched_at TEXT,
  source           TEXT,
  updated_at       TEXT,
  raw_json         TEXT
);

-- 5. 渠道拆分 ← feedback.channels = {渠道: 阅读数}
CREATE TABLE IF NOT EXISTS article_channels (
  article_uid  TEXT NOT NULL REFERENCES articles(article_uid),
  channel      TEXT NOT NULL,
  read         REAL,
  share        REAL,
  captured_at  TEXT,
  raw_json     TEXT,
  PRIMARY KEY (article_uid, channel)
);

-- 6. 漏斗拆分 ← feedback.funnel
CREATE TABLE IF NOT EXISTS article_funnel (
  article_uid  TEXT PRIMARY KEY REFERENCES articles(article_uid),
  delivered    REAL,
  msg_read     REAL,
  first_share  REAL,
  total_share  REAL,
  share_read   REAL,
  captured_at  TEXT,
  raw_json     TEXT
);

-- 7. 画像拆分 ← feedback.profile = {dim: {bucket: pct}}
CREATE TABLE IF NOT EXISTS article_profile (
  article_uid  TEXT NOT NULL REFERENCES articles(article_uid),
  dim          TEXT NOT NULL,
  bucket       TEXT NOT NULL,
  pct          REAL,
  captured_at  TEXT,
  raw_json     TEXT,
  PRIMARY KEY (article_uid, dim, bucket)
);

-- 8. 趋势拆分 ← feedback.trend = [{date, channel, read, share}, ...]
CREATE TABLE IF NOT EXISTS article_trend (
  article_uid  TEXT NOT NULL REFERENCES articles(article_uid),
  date         TEXT NOT NULL,
  channel      TEXT NOT NULL,
  read         REAL,
  share        REAL,
  raw_json     TEXT,
  PRIMARY KEY (article_uid, date, channel)
);

-- 9. 发后快照（增长方案 D；当前为空表，快照写入后即有数据）
CREATE TABLE IF NOT EXISTS article_snapshots (
  article_uid   TEXT NOT NULL REFERENCES articles(article_uid),
  bucket        TEXT NOT NULL,        -- 24h / 72h / 7d
  read          INTEGER,
  share         INTEGER,
  fav           INTEGER,
  like_count    INTEGER,
  recommend_pct REAL,
  captured_at   TEXT,
  raw_json      TEXT,
  PRIMARY KEY (article_uid, bucket)
);

-- 10. 运行台账 ← state/runs/*.json
CREATE TABLE IF NOT EXISTS runs (
  run_id       TEXT PRIMARY KEY,
  date         TEXT,                  -- 运行日，既非写作日也非发表日
  ts           TEXT,
  article_uid  TEXT,
  write_date   TEXT,
  publish_date TEXT,
  pillar       TEXT,
  theme        TEXT,
  title        TEXT,
  media_id     TEXT,
  duration_sec REAL,
  error        TEXT,
  raw_json     TEXT
);
CREATE INDEX IF NOT EXISTS idx_runs_article_uid ON runs(article_uid);

-- 11. 策略版本 ← strategy_history.jsonl
CREATE TABLE IF NOT EXISTS strategy_versions (
  version       TEXT PRIMARY KEY,
  built_at      TEXT,
  sample_size   INTEGER,
  confidence    TEXT,
  constraints   TEXT,                -- JSON 数组
  score_def     TEXT,                -- JSON 对象
  insights      TEXT,                -- JSON
  raw_json      TEXT
);

-- 12. 外部信号 ← external_signals.jsonl
CREATE TABLE IF NOT EXISTS external_signals (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  date             TEXT,
  title            TEXT,
  title_pattern    TEXT,
  hook_type        TEXT,
  engagement_level REAL,
  source           TEXT,
  url              TEXT,
  ts               TEXT,
  raw_json         TEXT
);

-- 13. 已验证规则 ← verified_rules.jsonl
CREATE TABLE IF NOT EXISTS verified_rules (
  directive_id TEXT PRIMARY KEY,
  rule         TEXT,
  type         TEXT,
  dim          TEXT,
  val          TEXT,
  direction    TEXT,
  evidence     TEXT,
  basis        TEXT,
  from_version TEXT,
  status       TEXT,
  rejected_at  TEXT,
  ts           TEXT,
  raw_json     TEXT
);
