FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    TZ=Asia/Shanghai

# requests: 公众号草稿 API；xlrd: 旧版 .xls 分析导出导入
# librsvg2-bin: make_cover.py / 架构图的 SVG → PNG 转换（HTTP 工具 wb_make_cover 依赖）
RUN apt-get update && apt-get install -y --no-install-recommends librsvg2-bin \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir requests==2.32.3 xlrd==2.0.1

# 与宿主机 scpun(uid 1000) 对齐，避免挂载目录写文件变 root
RUN groupadd -g 1000 app && useradd -u 1000 -g app -m app

WORKDIR /data/articles

# 代码和数据都来自挂载的 articles/ 目录，镜像里只放启动脚本
COPY deploy/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

USER app
EXPOSE 8731 8732
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
