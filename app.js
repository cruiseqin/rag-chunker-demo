// RAG文档切片与检索演示 - 主应用逻辑
// 2.5文章配套代码

let chunker = null;
let currentChunks = [];
let uploadedFile = null;

// ==================== 文件上传功能 ====================

/**
 * 初始化拖拽上传
 */
function initDragAndDrop() {
  const uploadArea = document.getElementById('uploadArea');
  const fileInput = document.getElementById('fileInput');

  // 点击上传
  uploadArea.addEventListener('click', () => {
    fileInput.click();
  });

  // 拖拽进入
  uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('dragover');
  });

  // 拖拽离开
  uploadArea.addEventListener('dragleave', () => {
    uploadArea.classList.remove('dragover');
  });

  // 拖拽放下
  uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      processFile(files[0]);
    }
  });
}

/**
 * 处理文件选择
 */
function handleFileUpload(event) {
  const file = event.target.files[0];
  if (file) {
    processFile(file);
  }
}

/**
 * 处理文件读取
 */
function processFile(file) {
  // 验证文件类型
  const allowedTypes = ['.txt', '.md', '.json', '.csv', '.log'];
  const fileExt = '.' + file.name.split('.').pop().toLowerCase();
  
  if (!allowedTypes.includes(fileExt)) {
    alert(`不支持的文件格式：${fileExt}\n\n支持的格式：${allowedTypes.join(', ')}`);
    return;
  }

  // 验证文件大小（限制10MB）
  const maxSize = 10 * 1024 * 1024;
  if (file.size > maxSize) {
    alert(`文件过大：${formatFileSize(file.size)}\n\n最大限制：10MB`);
    return;
  }

  uploadedFile = file;
  
  // 显示文件信息
  showFileInfo(file);

  // 读取文件内容
  const reader = new FileReader();
  
  reader.onload = (e) => {
    let content = e.target.result;
    
    // 如果是JSON文件，尝试格式化
    if (fileExt === '.json') {
      try {
        const jsonObj = JSON.parse(content);
        // 提取JSON中的文本内容（简单处理）
        content = extractTextFromJSON(jsonObj);
      } catch (err) {
        console.warn('JSON解析失败，使用原始内容:', err);
      }
    }
    
    // 填充到文本框
    document.getElementById('documentText').value = content;
    
    // 自动执行切片
    setTimeout(() => {
      chunkDocument();
    }, 300);
  };
  
  reader.onerror = () => {
    alert('文件读取失败，请重试');
    removeFile();
  };
  
  reader.readAsText(file, 'UTF-8');
}

/**
 * 从JSON对象中提取文本内容
 */
function extractTextFromJSON(obj, depth = 0) {
  if (depth > 5) return ''; // 防止过深嵌套
  
  if (typeof obj === 'string') {
    return obj;
  } else if (Array.isArray(obj)) {
    return obj.map(item => extractTextFromJSON(item, depth + 1)).join('\n\n');
  } else if (typeof obj === 'object' && obj !== null) {
    return Object.values(obj)
      .map(val => extractTextFromJSON(val, depth + 1))
      .filter(text => text.length > 0)
      .join('\n\n');
  }
  
  return String(obj);
}

/**
 * 显示文件信息
 */
function showFileInfo(file) {
  const fileInfo = document.getElementById('fileInfo');
  const fileName = document.getElementById('fileName');
  const fileSize = document.getElementById('fileSize');
  
  fileName.textContent = file.name;
  fileSize.textContent = formatFileSize(file.size);
  fileInfo.classList.add('show');
  
  // 隐藏上传区域
  document.getElementById('uploadArea').style.display = 'none';
}

/**
 * 移除已上传文件
 */
function removeFile() {
  uploadedFile = null;
  document.getElementById('fileInput').value = '';
  document.getElementById('fileInfo').classList.remove('show');
  document.getElementById('uploadArea').style.display = 'block';
}

/**
 * 格式化文件大小
 */
function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

// ==================== UI交互函数 ====================

/**
 * 执行文档切片
 */
function chunkDocument() {
  const text = document.getElementById('documentText').value.trim();
  const chunkSize = parseInt(document.getElementById('chunkSize').value);
  const chunkOverlap = parseInt(document.getElementById('chunkOverlap').value);
  const strategy = document.getElementById('chunkStrategy').value;

  if (!text) {
    alert('请先输入文档内容');
    return;
  }

  // 创建切片器
  chunker = new DocumentChunker({
    chunkSize,
    chunkOverlap,
    strategy
  });

  // 执行切片
  const startTime = performance.now();
  currentChunks = chunker.splitText(text, {
    source: 'manual-input',
    timestamp: new Date().toISOString()
  });
  const endTime = performance.now();

  // 更新统计信息
  updateStats(currentChunks, text.length, endTime - startTime);

  // 渲染切片结果
  renderChunks(currentChunks);

  // 验证切片质量
  const validation = chunker.validateChunks(currentChunks);
  if (!validation.valid) {
    console.warn('切片质量问题:', validation.issues);
  }
}

/**
 * 更新统计面板
 */
function updateStats(chunks, totalChars, processingTime) {
  const totalChunks = chunks.length;
  const avgSize = totalChunks > 0 
    ? Math.round(chunks.reduce((sum, c) => sum + c.content.length, 0) / totalChunks)
    : 0;
  const overlapRatio = chunker ? chunker.getOverlapRatio() : 0;

  document.getElementById('totalChunks').textContent = totalChunks;
  document.getElementById('avgChunkSize').textContent = avgSize;
  document.getElementById('overlapRatio').textContent = `${overlapRatio}%`;
  document.getElementById('totalChars').textContent = totalChars;
}

/**
 * 渲染切片列表
 */
function renderChunks(chunks) {
  const container = document.getElementById('chunksContainer');
  
  if (chunks.length === 0) {
    container.innerHTML = '<p style="color: #9ca3af; text-align: center; padding: 40px 0;">没有生成任何切片</p>';
    return;
  }

  container.innerHTML = chunks.map((chunk, index) => `
    <div class="chunk-item">
      <div class="chunk-header">
        <span class="chunk-index">Chunk ${index + 1}</span>
        <span class="chunk-size">${chunk.content.length} 字符</span>
      </div>
      <div class="chunk-content">${escapeHtml(chunk.content)}</div>
      <div class="chunk-meta">
        位置: ${chunk.metadata.charStart}-${chunk.metadata.charEnd} | 
        重叠: ${index > 0 ? calculateOverlap(chunks[index-1], chunk) : 0} 字符
      </div>
    </div>
  `).join('');
}

/**
 * 计算两个chunk之间的重叠字符数
 */
function calculateOverlap(prevChunk, currChunk) {
  const prevEnd = prevChunk.metadata.charEnd;
  const currStart = currChunk.metadata.charStart;
  return Math.max(0, prevEnd - currStart);
}

/**
 * 测试检索功能（模拟向量相似度搜索）
 */
function testRetrieval() {
  const queryText = document.getElementById('queryText').value.trim();
  const topK = parseInt(document.getElementById('topK').value);

  if (!queryText) {
    alert('请输入查询问题');
    return;
  }

  if (currentChunks.length === 0) {
    alert('请先执行文档切片');
    return;
  }

  // 模拟向量检索（使用简单的文本相似度）
  const results = simulateVectorSearch(queryText, currentChunks, topK);
  
  // 渲染检索结果
  renderSearchResults(results, queryText);
}

/**
 * 模拟向量搜索（实际项目中应该调用真实的embedding API）
 * 这里使用简化的TF-IDF或关键词匹配
 */
function simulateVectorSearch(query, chunks, topK) {
  // 分词（简单按空格和标点分割）
  const queryTerms = tokenize(query);
  
  // 计算每个chunk的相似度分数
  const scored = chunks.map((chunk, index) => {
    const score = calculateSimilarity(queryTerms, chunk.content);
    return {
      ...chunk,
      score,
      index
    };
  });

  // 按分数降序排序，取topK
  const sorted = scored.sort((a, b) => b.score - a.score);
  return sorted.slice(0, topK);
}

/**
 * 简单的文本分词
 */
function tokenize(text) {
  return text
    .toLowerCase()
    .split(/[\s\u3000,\.\?!;，。？！；]+/)
    .filter(term => term.length > 1); // 过滤单字符
}

/**
 * 计算查询与文本的相似度（简化版）
 * 实际项目应使用cosine similarity on embeddings
 */
function calculateSimilarity(queryTerms, text) {
  const textLower = text.toLowerCase();
  let matchCount = 0;
  let totalWeight = 0;

  queryTerms.forEach(term => {
    // 计算词频
    const regex = new RegExp(term, 'g');
    const matches = textLower.match(regex);
    const freq = matches ? matches.length : 0;
    
    if (freq > 0) {
      matchCount++;
      // 权重：词频的对数（避免高频词主导）
      totalWeight += Math.log(freq + 1);
    }
  });

  // 归一化分数（0-1之间）
  if (queryTerms.length === 0) return 0;
  
  const coverage = matchCount / queryTerms.length; // 覆盖度
  const density = totalWeight / text.length; // 密度
  
  // 综合评分：覆盖度占70%，密度占30%
  return coverage * 0.7 + Math.min(density * 10, 1) * 0.3;
}

/**
 * 渲染检索结果
 */
function renderSearchResults(results, query) {
  const container = document.getElementById('searchResults');
  
  if (results.length === 0) {
    container.innerHTML = '<p style="color: #9ca3af; text-align: center; padding: 40px 0;">未找到相关结果</p>';
    return;
  }

  container.innerHTML = results.map((result, rank) => {
    // 根据分数确定等级
    let scoreClass = 'score-low';
    let scoreText = '相关性弱';
    
    if (result.score >= 0.5) {
      scoreClass = 'score-high';
      scoreText = '非常相关';
    } else if (result.score >= 0.3) {
      scoreClass = 'score-medium';
      scoreText = '比较相关';
    }

    // 高亮关键词
    const highlightedContent = highlightKeywords(result.content, query);

    return `
      <div class="result-item">
        <div class="result-header">
          <span class="chunk-index">Rank #${rank + 1}</span>
          <span class="similarity-score ${scoreClass}">
            ${scoreText} (${(result.score * 100).toFixed(1)}%)
          </span>
        </div>
        <div class="result-content">${highlightedContent}</div>
        <div class="result-meta">
          Chunk索引: ${result.metadata.chunkIndex} | 
          长度: ${result.content.length} 字符 | 
          位置: ${result.metadata.charStart}-${result.metadata.charEnd}
        </div>
      </div>
    `;
  }).join('');
}

/**
 * 高亮关键词
 */
function highlightKeywords(text, query) {
  const terms = tokenize(query).filter(t => t.length > 1);
  let highlighted = escapeHtml(text);
  
  terms.forEach(term => {
    const regex = new RegExp(`(${term})`, 'gi');
    highlighted = highlighted.replace(regex, '<span class="highlight">$1</span>');
  });
  
  return highlighted;
}

/**
 * HTML转义
 */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * 加载示例文档
 */
function loadExample() {
  const examples = [
    {
      name: 'React性能优化',
      content: `React性能优化是前端开发中的重要课题。首先，我们需要理解React的渲染机制。React使用虚拟DOM来优化更新过程，当状态改变时，React会创建一个新的虚拟DOM树，然后与旧的虚拟DOM树进行比较，这个过程叫做diffing。

其次，合理使用React.memo可以避免不必要的组件重渲染。React.memo是一个高阶组件，它会记忆组件的渲染结果，只有当props发生变化时才重新渲染。这对于纯展示组件特别有用。

第三，useMemo和useCallback是两个重要的Hook。useMemo用于缓存计算结果，避免在每次渲染时都执行昂贵的计算。useCallback则用于缓存函数引用，防止因为函数引用变化导致的子组件重渲染。

另外，代码分割也是提升性能的关键手段。通过React.lazy和Suspense，我们可以实现组件的懒加载，只在需要时才加载对应的代码块。这样可以显著减少首屏加载时间。

最后，虚拟列表技术对于长列表渲染非常有效。当需要渲染成千上万条数据时，只渲染可视区域内的元素，可以大幅降低DOM节点数量，提升滚动性能。`
    },
    {
      name: 'Vue响应式原理',
      content: `Vue 3的响应式系统基于Proxy实现，相比Vue 2的Object.defineProperty有显著优势。Proxy可以检测到属性的添加和删除，而不仅仅是修改。这使得Vue 3能够更全面地追踪数据变化。

响应式的核心流程包括：数据劫持、依赖收集和触发更新。当我们访问响应式对象时，Proxy的get拦截器会被触发，此时进行依赖收集。当数据改变时，set拦截器被触发，通知所有依赖进行更新。

ref和reactive是Vue 3提供的两个主要API。ref用于创建基本类型的响应式数据，通过.value访问。reactive用于创建对象类型的响应式数据，直接访问属性即可。

computed属性用于创建派生状态，它会自动追踪依赖并在依赖变化时重新计算。watch则用于侦听特定数据的变化并执行副作用。

在实际开发中，我们应该避免在模板中使用复杂的表达式，而是使用computed属性。这样不仅可以提高性能，还能让代码更易维护。`
    }
  ];

  const randomExample = examples[Math.floor(Math.random() * examples.length)];
  document.getElementById('documentText').value = randomExample.content;
  
  // 自动执行切片
  setTimeout(() => {
    chunkDocument();
  }, 100);
}

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', () => {
  // 初始化拖拽上传
  initDragAndDrop();
  
  // 监听配置变化，实时提示
  document.getElementById('chunkSize').addEventListener('change', () => {
    if (currentChunks.length > 0) {
      console.log('配置已更改，请重新执行切片以查看效果');
    }
  });
});
