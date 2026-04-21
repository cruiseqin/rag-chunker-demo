# RAG文档切片与检索演示 - 2.5文章配套代码

完整的RAG文档切片算法实现，包含智能分隔符策略、重叠控制、元数据保留和向量检索演示。

## 📁 项目结构

```
rag-chunker-demo/
├── index.html          # 三栏式交互界面
├── chunker.js          # 核心切片器实现（DocumentChunker类）
├── app.js              # UI逻辑与检索演示
└── README.md           # 说明文档
```

## 🚀 快速开始

直接用浏览器打开 `index.html` 即可运行，无需任何构建步骤或依赖安装。

```bash
# Windows
start code\rag-chunker-demo\index.html

# macOS
open code/rag-chunker-demo/index.html
```

## ✨ 核心功能

### 1. 三种切片策略

**智能分隔符（推荐）**
- 按语义边界切分（段落 > 句子 > 词语）
- 自动寻找最佳切分点
- 保持上下文完整性

**固定长度**
- 简单粗暴的等长切分
- 适合结构化数据
- 可能切断语义

**按段落**
- 以自然段为单位
- 合并短段落
- 适合文章类文档

### 2. 重叠策略

相邻chunk之间保留部分重叠内容，避免关键信息被切在边界上。

```javascript
// 示例配置
const chunker = new DocumentChunker({
  chunkSize: 500,      // 每块500字符
  chunkOverlap: 50,    // 重叠50字符（10%）
  strategy: 'smart'    // 智能策略
});
```

### 3. 元数据保留

每个chunk都包含丰富的元数据：

```javascript
{
  content: "切片内容...",
  metadata: {
    source: "manual-input",
    chunkIndex: 0,        // 切片索引
    charStart: 0,         // 起始位置
    charEnd: 500,         // 结束位置
    chunkSize: 500,       // 实际长度
    timestamp: "..."      // 时间戳
  }
}
```

### 4. 检索测试

内置简化的文本相似度搜索，演示RAG检索流程：
- 关键词匹配
- TF-IDF简化版
- 相似度排序
- 结果高亮

## 📖 核心API

### DocumentChunker类

```javascript
// 创建切片器
const chunker = new DocumentChunker(options);

// 执行切片
const chunks = chunker.splitText(text, metadata);

// 获取重叠比例
const ratio = chunker.getOverlapRatio();

// 验证切片质量
const validation = chunker.validateChunks(chunks);
```

### 配置选项

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| chunkSize | number | 500 | 每块最大字符数 |
| chunkOverlap | number | 50 | 重叠字符数 |
| strategy | string | 'smart' | 切片策略 |
| separators | array | [...] | 自定义分隔符 |

### 返回值结构

```javascript
[
  {
    content: "切片文本",
    metadata: {
      chunkIndex: 0,
      charStart: 0,
      charEnd: 500,
      chunkSize: 500
    }
  },
  // ...更多chunks
]
```

## 💡 使用建议

### 切片大小选择

- **短文档** (< 5000字): 300-500字符
- **中长文档** (5000-20000字): 500-800字符
- **长文档** (> 20000字): 800-1000字符

### 重叠比例建议

- **技术文档**: 10-15%（代码片段需要完整上下文）
- **普通文章**: 5-10%
- **对话记录**: 15-20%（保持对话连贯性）

### 切片质量检查

```javascript
const validation = chunker.validateChunks(chunks);
if (!validation.valid) {
  console.warn('质量问题:', validation.issues);
  // 可能需要调整chunkSize或strategy
}
```

## 🔧 实际项目集成

### 配合ChromaDB使用

```javascript
import ChromaClient from './chroma-client.js';
import DocumentChunker from './chunker.js';

// 1. 切片
const chunker = new DocumentChunker({ chunkSize: 500, chunkOverlap: 50 });
const chunks = chunker.splitText(documentText);

// 2. 生成向量（调用后端embedding服务）
const embeddings = await Promise.all(
  chunks.map(chunk => generateEmbedding(chunk.content))
);

// 3. 存入Chroma
const chroma = new ChromaClient('http://localhost:8000', 'docs');
await chroma.addDocuments(
  chunks.map(c => c.content),
  embeddings,
  chunks.map(c => `doc-${c.metadata.chunkIndex}`)
);
```

### 配合LLM API

```javascript
// RAG问答流程
async function ragAnswer(question, chunks) {
  // 1. 检索相关chunks
  const results = await vectorSearch(question, chunks, topK=3);
  
  // 2. 构造prompt
  const context = results.map(r => r.content).join('\n\n');
  const prompt = `基于以下知识回答问题：\n\n${context}\n\n问题：${question}`;
  
  // 3. 调用LLM
  const answer = await callLLMAPI(prompt);
  
  return {
    answer,
    sources: results.map(r => ({
      content: r.content,
      score: r.score
    }))
  };
}
```

## ⚠️ 注意事项

### 1. 浏览器端性能限制

当前演示使用简化的文本匹配，实际项目应该：
- 使用真实的embedding模型（如all-MiniLM-L6-v2）
- 将向量化放到后端处理
- 使用向量数据库进行检索

### 2. 中文分词

当前的tokenize函数比较简单，生产环境建议使用：
- [jieba.js](https://github.com/yanyiwu/nodejieba)（Node.js）
- 后端Python jieba分词
- LLM API的分词服务

### 3. 特殊文档类型

- **PDF**: 需要先提取文本，注意页眉页脚处理
- **Word**: 保留标题层级，按章节切片
- **代码**: 按函数/类切片，保持语法完整

## 📊 性能优化

1. **批量处理**: 多文档一起切片时，使用Web Workers避免阻塞UI
2. **缓存结果**: 相同文档不要重复切片
3. **懒加载**: 大文档可以分段加载和切片
4. **索引优化**: 建立倒排索引加速检索

## 🔗 相关资源

- [2.5文章原文](../../new/2.5-RAG基础文档切片与检索逻辑.md)
- [ChromaDB官方文档](https://docs.trychroma.com/)
- [LangChain Text Splitter](https://js.langchain.com/docs/modules/data_connection/document_transformers/)

## 📝 License

MIT License
