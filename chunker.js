// RAG文档切片器 - 2.5文章配套代码
// 实现智能分隔符切片、重叠策略、元数据保留

class DocumentChunker {
  constructor(options = {}) {
    this.chunkSize = options.chunkSize || 500;        // 每块最大字符数
    this.chunkOverlap = options.chunkOverlap || 50;   // 重叠字符数
    this.strategy = options.strategy || 'smart';      // 切片策略
    
    // 分隔符优先级（从粗到细）
    this.separators = options.separators || [
      '\n\n\n',   // 三换行（章节）
      '\n\n',     // 双换行（段落）
      '\n',       // 单换行（行）
      '。',       // 句号
      '！',       // 感叹号
      '？',       // 问号
      '；',       // 分号
      '，',       // 逗号
      ' ',        // 空格
      ''          // 字符级别（最后手段）
    ];
  }

  /**
   * 主入口：将文档切分为chunks
   * @param {string} text - 原始文本
   * @param {object} metadata - 元数据（文档来源等）
   * @returns {array} 切片数组
   */
  splitText(text, metadata = {}) {
    if (!text || text.trim().length === 0) {
      return [];
    }

    let chunks = [];

    // 根据策略选择切片方法
    switch (this.strategy) {
      case 'fixed':
        chunks = this._fixedSplit(text, metadata);
        break;
      case 'paragraph':
        chunks = this._paragraphSplit(text, metadata);
        break;
      case 'smart':
      default:
        chunks = this._smartSplit(text, metadata);
        break;
    }

    // 过滤空chunk
    return chunks.filter(chunk => chunk.content.trim().length > 0);
  }

  /**
   * 智能分隔符切片（推荐）
   * 尝试在语义边界处切分，保持完整性
   */
  _smartSplit(text, baseMetadata) {
    const chunks = [];
    let startIndex = 0;

    while (startIndex < text.length) {
      // 计算当前块的结束位置
      let endIndex = startIndex + this.chunkSize;
      
      if (endIndex >= text.length) {
        // 剩余内容不足一块，直接取完
        endIndex = text.length;
      } else {
        // 尝试在最佳分隔符处截断
        endIndex = this._findBestSplitPoint(text, startIndex, endIndex);
      }

      // 提取chunk内容
      const chunkText = text.slice(startIndex, endIndex).trim();
      
      if (chunkText.length > 0) {
        chunks.push({
          content: chunkText,
          metadata: {
            ...baseMetadata,
            chunkIndex: chunks.length,
            charStart: startIndex,
            charEnd: endIndex,
            chunkSize: chunkText.length
          }
        });
      }

      // 移动起始位置（考虑重叠）
      startIndex = endIndex - this.chunkOverlap;
      
      // 确保有进展（避免死循环）
      if (startIndex <= chunks[chunks.length - 1]?.metadata.charStart) {
        startIndex = endIndex;
      }
    }

    return chunks;
  }

  /**
   * 固定长度切片（简单粗暴）
   */
  _fixedSplit(text, baseMetadata) {
    const chunks = [];
    let index = 0;

    while (index < text.length) {
      const endIndex = Math.min(index + this.chunkSize, text.length);
      const chunkText = text.slice(index, endIndex).trim();
      
      if (chunkText.length > 0) {
        chunks.push({
          content: chunkText,
          metadata: {
            ...baseMetadata,
            chunkIndex: chunks.length,
            charStart: index,
            charEnd: endIndex,
            chunkSize: chunkText.length
          }
        });
      }

      index = endIndex - this.chunkOverlap;
    }

    return chunks;
  }

  /**
   * 按段落切片
   */
  _paragraphSplit(text, baseMetadata) {
    const paragraphs = text.split(/\n\n+/);
    const chunks = [];
    let currentChunk = '';
    let startIndex = 0;

    paragraphs.forEach((para, idx) => {
      const paraTrimmed = para.trim();
      if (!paraTrimmed) return;

      // 如果当前chunk加上新段落不超过限制，就合并
      if (currentChunk.length + paraTrimmed.length <= this.chunkSize) {
        currentChunk += (currentChunk ? '\n\n' : '') + paraTrimmed;
      } else {
        // 保存当前chunk
        if (currentChunk) {
          chunks.push({
            content: currentChunk,
            metadata: {
              ...baseMetadata,
              chunkIndex: chunks.length,
              charStart: startIndex,
              chunkSize: currentChunk.length
            }
          });
        }
        
        // 开始新chunk
        currentChunk = paraTrimmed;
        startIndex = text.indexOf(paraTrimmed, startIndex);
      }
    });

    // 处理最后一个chunk
    if (currentChunk) {
      chunks.push({
        content: currentChunk,
        metadata: {
          ...baseMetadata,
          chunkIndex: chunks.length,
          charStart: startIndex,
          chunkSize: currentChunk.length
        }
      });
    }

    return chunks;
  }

  /**
   * 寻找最佳切分点
   * 优先在语义边界（段落、句子）处切分
   */
  _findBestSplitPoint(text, start, end) {
    const searchWindow = text.slice(start, end);
    
    // 从粗到细尝试各个分隔符
    for (const separator of this.separators) {
      if (separator === '') continue; // 跳过空分隔符
      
      const lastSepIndex = searchWindow.lastIndexOf(separator);
      
      if (lastSepIndex !== -1) {
        const splitPos = start + lastSepIndex + separator.length;
        
        // 确保切分点不要太靠前（至少60%的chunk大小）
        if (splitPos - start >= this.chunkSize * 0.6) {
          return splitPos;
        }
      }
    }

    // 如果找不到合适的分隔符，就在末尾硬切
    return end;
  }

  /**
   * 计算重叠比例
   */
  getOverlapRatio() {
    return ((this.chunkOverlap / this.chunkSize) * 100).toFixed(1);
  }

  /**
   * 验证切片质量
   */
  validateChunks(chunks) {
    const issues = [];

    // 检查是否有过短的chunk
    const shortChunks = chunks.filter(c => c.content.length < 50);
    if (shortChunks.length > 0) {
      issues.push(`发现 ${shortChunks.length} 个过短的chunk (<50字符)`);
    }

    // 检查是否有过长的chunk
    const longChunks = chunks.filter(c => c.content.length > this.chunkSize * 1.2);
    if (longChunks.length > 0) {
      issues.push(`发现 ${longChunks.length} 个过长的chunk (>120%目标大小)`);
    }

    // 检查重叠是否合理
    for (let i = 1; i < chunks.length; i++) {
      const prevEnd = chunks[i - 1].metadata.charEnd;
      const currStart = chunks[i].metadata.charStart;
      const overlap = prevEnd - currStart;
      
      if (overlap < 0) {
        issues.push(`Chunk ${i} 与前一个chunk之间存在间隙`);
      }
    }

    return {
      valid: issues.length === 0,
      issues
    };
  }
}

// 导出供模块化使用
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DocumentChunker;
}
