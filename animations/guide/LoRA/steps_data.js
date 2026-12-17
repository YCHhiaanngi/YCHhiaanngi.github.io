/**
 * LoRA 论文精读与官方复现仓库（microsoft/LoRA）同步图解 — 8 步结构化数据
 * 论文来源：Hu et al., "LoRA: Low-Rank Adaptation of Large Language Models", ICLR 2022 (arXiv:2106.09685)
 * 官方仓库：https://github.com/microsoft/LoRA
 *
 * 每一节严格实现「论文原文摘录 ↔ 官方源码真实行号 ↔ 张量动态几何 ↔ 核心公式」四维同步。
 */

window.LORA_META = {
  paperUrl: 'https://arxiv.org/abs/2106.09685',
  paperPdfUrl: 'https://arxiv.org/pdf/2106.09685',
  repoUrl: 'https://github.com/microsoft/LoRA'
};

window.GUIDE_STEPS = [
  // ==========================================================================
  // STEP 1: 全量微调瓶颈与 LoRA 总览 (L1)
  // ==========================================================================
  {
    id: 'problem-overview',
    shortTitle: '问题与总览',
    title: '全量微调的存储灾难与 LoRA 低秩适配范式',
    level: 'L1',
    levelLabel: 'L1 宏观动机层',
    paperSection: 'Abstract · §1–§2 Eq.(1)–(2)',
    paperUrl: 'https://arxiv.org/pdf/2106.09685',
    paperQuote: [
      { text: '“As we pre-train larger models, full fine-tuning, which retrains all model parameters, becomes less feasible. ', subs: [0] },
      { text: 'We propose Low-Rank Adaptation, or LoRA, which freezes the pre-trained model weights and injects trainable rank decomposition matrices into each layer of the Transformer architecture. ', subs: [1] },
      { text: 'Compared to GPT-3 175B fine-tuned with Adam, LoRA can reduce the number of trainable parameters by 10,000 times and the GPU memory requirement by 3 times.”', subs: [2] }
    ],
    paperNote: '<b>论文核心动机</b>：GPT-3 175B 全量微调会为每个下游任务产出一份 <b>350GB</b> 独立权重副本；LoRA 冻结预训练主干 $\\Phi_0$，仅用极低维参数 $\\Theta$ 表达增量 $\\Delta\\Phi(\\Theta)$（点击右图模块可直达细节）。',
    codeTitle: 'loralib/utils.py',
    lineRange: 'L13–L37',
    repoUrl: 'https://github.com/microsoft/LoRA/blob/main/loralib/utils.py#L13-L37',
    codeLines: [
      { ln: 13, text: 'def mark_only_lora_as_trainable(model: nn.Module, bias: str = \'none\') -> None:' },
      { ln: 14, text: '    for n, p in model.named_parameters():' },
      { ln: 15, text: '        if \'lora_\' not in n:' },
      { ln: 16, text: '            p.requires_grad = False          # 冻结全部预训练主干 W₀' },
      { ln: 34, text: 'def lora_state_dict(model: nn.Module, bias: str = \'none\'):' },
      { ln: 35, text: '    my_state_dict = model.state_dict()' },
      { ln: 36, text: '    if bias == \'none\':' },
      { ln: 37, text: '        return {k: my_state_dict[k] for k in my_state_dict if \'lora_\' in k}' }
    ],
    codeCallout: '<strong>论文 ↔ 代码</strong>：仓库仅用 8 行工具函数就落定了论文第 2 节的约束优化：<code>mark_only_lora_as_trainable</code> 冻结非 <code>lora_</code> 权重，<code>lora_state_dict</code> 保存仅 ~35MB 的极轻增量权重。',
    substeps: [
      {
        label: '① 全量微调瓶颈',
        activeLines: [14, 15],
        caption: '全量微调为每个任务完整拷贝并更新 <code>175B</code> 参数（每任务 <code>350GB</code>），多任务部署成本线性爆炸。'
      },
      {
        label: '② LoRA 冻结 + 旁路注入',
        activeLines: [13, 14, 15, 16],
        caption: '<code>requires_grad = False</code> 锁死共享主干 <code>W₀</code>，仅训练各注意力层注入的低秩旁路 <code>A, B</code>（参数量 <code>0.01%</code>）。'
      },
      {
        label: '③ 极轻 Checkpoint 导出',
        activeLines: [34, 35, 36, 37],
        caption: '<code>lora_state_dict</code> 只导出含 <code>lora_</code> 前缀的张量，单任务权重从 <code>350GB</code> 压缩至 <code>~35MB</code>（约 <code>10,000×</code>）。'
      }
    ],
    latex: `$$\\max_{\\Theta} \\sum_{(x,y)\\in\\mathcal{Z}} \\sum_{t=1}^{|y|} \\log P_{\\Phi_0 + \\Delta\\Phi(\\Theta)}(y_t \\mid x, y_{<t}), \\qquad |\\Theta| \\ll |\\Phi_0|\\;(\\approx 0.01\\%)$$`,
    explain: `<ul>
      <li><b>固有低秩假设</b>：受 Aghajanyan et al. (2020) 启发，论文假设模型适配特定任务时的权重变化 $\\Delta W$ 具有极低的内在秩（intrinsic rank）。</li>
      <li><b>克服既有 PEFT 缺陷</b>：相比 Adapter（串行引入推理延迟）和 Prefix-Tuning（挤压可用序列长度），LoRA <b>零延迟且不占上下文</b>。</li>
    </ul>`
  },

  // ==========================================================================
  // STEP 2: 核心低秩旁路架构 (L2)
  // ==========================================================================
  {
    id: 'low-rank-branch',
    shortTitle: '低秩旁路架构',
    title: '核心结构：冻结主路 W₀ 与低秩瓶颈旁路 A → B',
    level: 'L2',
    levelLabel: 'L2 模块机制层',
    paperSection: '§4.1 · Eq.(3) & Fig.1',
    paperUrl: 'https://arxiv.org/pdf/2106.09685',
    paperQuote: [
      { text: '“For a pre-trained weight matrix W₀ ∈ R^{d×k}, we constrain its update by representing the latter with a low-rank decomposition W₀ + ΔW = W₀ + BA, where B ∈ R^{d×r}, A ∈ R^{r×k}, and the rank r ≪ min(d, k). ', subs: [1] },
      { text: 'During training, W₀ is frozen and does not receive gradient updates, while A and B contain trainable parameters. ', subs: [0] },
      { text: 'Note that both W₀ and ΔW = BA are multiplied with the same input, and their respective output vectors are summed coordinate-wise.”', subs: [2] }
    ],
    paperNote: '<b>几何直觉</b>：以 $d=k=768, r=8$ 为例，旁路用<b>压缩梯形 $A (768\\to 8)$</b> 与<b>扩张梯形 $B (8\\to 768)$</b> 构成“沙漏瓶颈”，将 $589{,}824$ 参数压缩到 $12{,}288$（仅 $2.08\\%$）。',
    codeTitle: 'loralib/layers.py · Linear',
    lineRange: 'L109–L152',
    repoUrl: 'https://github.com/microsoft/LoRA/blob/main/loralib/layers.py#L109-L152',
    codeLines: [
      { ln: 109, text: 'if r > 0:' },
      { ln: 110, text: '    self.lora_A = nn.Parameter(self.weight.new_zeros((r, in_features)))' },
      { ln: 111, text: '    self.lora_B = nn.Parameter(self.weight.new_zeros((out_features, r)))' },
      { ln: 112, text: '    self.scaling = self.lora_alpha / self.r         # 16 / 8 = 2.0' },
      { ln: 114, text: '    self.weight.requires_grad = False               # 冻结 W₀' },
      { ln: 147, text: 'if self.r > 0 and not self.merged:' },
      { ln: 148, text: '    result = F.linear(x, T(self.weight), bias=self.bias)' },
      { ln: 149, text: '    result += (self.lora_dropout(x) @ self.lora_A.T @ self.lora_B.T) * self.scaling' },
      { ln: 150, text: '    return result' }
    ],
    codeCallout: '<strong>论文 ↔ 代码</strong>：行 149 严格按 <code>(x @ Aᵀ) @ Bᵀ</code> 从左向右结合！先降到 <code>(B, T, 8)</code> 再升回 <code>768</code>，计算量仅 $O(r(d+k))$，避免显式构造巨大的 $d\\times k$ 矩阵 $BA$。',
    substeps: [
      {
        label: '① 冻结主路 W₀x',
        activeLines: [114, 148],
        caption: '输入 <code>x (B=2, T=4, k=768)</code> 先穿过等维冻结梯形 <code>W₀ (768 → 768)</code>，主路权重锁死不接收梯度。'
      },
      {
        label: '② 低秩沙漏旁路 A → B',
        activeLines: [109, 110, 111, 112, 149],
        caption: '同一 <code>x</code> 经 Dropout 进入压缩梯形 <code>A (768 → 8)</code>，在 <code>r=8</code> 瓶颈后经扩张梯形 <code>B (8 → 768)</code> 并乘以 <code>α/r = 2.0</code>。'
      },
      {
        label: '③ 逐元素汇合 h = W₀x + Δh',
        activeLines: [147, 148, 149, 150],
        caption: '主路输出 <code>W₀x</code> 与低秩增量 <code>Δh</code> 按坐标相加 <code>⊕</code>，输出维度严格保持 <code>(B=2, T=4, d=768)</code>。'
      }
    ],
    latex: `$$\\mathbf{h} = \\mathbf{W}_0 \\mathbf{x} + \\frac{\\alpha}{r}\\mathbf{B}(\\mathbf{A}\\mathbf{x}), \\qquad \\mathbf{x}\\in\\mathbb{R}^{B\\times T\\times 768},\\; \\mathbf{A}\\in\\mathbb{R}^{8\\times 768},\\; \\mathbf{B}\\in\\mathbb{R}^{768\\times 8}$$`,
    explain: `<ul>
      <li><b>参数量锐减</b>：单层 <code>768×768</code> 需 <code>589,824</code> 参数；低秩分解 <code>r=8</code> 仅需 <code>r(d+k) = 12,288</code>（降为 <b>2.08%</b>），在 GPT-3 <code>d=12288, r=4</code> 下更降至 <b>0.065%</b>。</li>
      <li><b>无非线性激活</b>：旁路 $A \\to B$ 之间<b>不加 ReLU/GELU</b>，这正是后续推理阶段可无损合并为 $W_0 + \\frac{\\alpha}{r}BA$ 的数学前提。</li>
    </ul>`
  },

  // ==========================================================================
  // STEP 3: 非对称初始化与 α/r 缩放律 (L3)
  // ==========================================================================
  {
    id: 'init-scaling',
    shortTitle: '初始化与缩放',
    title: '非对称初始化（A 随机, B 全零）与 α/r 缩放稳定律',
    level: 'L3',
    levelLabel: 'L3 算子与数值层',
    paperSection: '§4.1 · Initialization & Scaling',
    paperUrl: 'https://arxiv.org/pdf/2106.09685',
    paperQuote: [
      { text: '“We use a random Gaussian initialization for A and zero for B, so ΔW = BA is zero at the beginning of training. ', subs: [0, 1] },
      { text: 'We then scale ΔWx by α/r, where α is a constant in r. ', subs: [2] },
      { text: 'When optimizing with Adam, tuning α is roughly the same as tuning the learning rate if we scale the initialization appropriately. As a result, we simply set α to the first r we try and do not tune it.”', subs: [2] }
    ],
    paperNote: '<b>为何不能全零？</b>若 $A=0, B=0$，链式法则下 $\\nabla_A\\mathcal{L}=\\nabla_B\\mathcal{L}=0$ 将陷入死锁！设 $B=0, A\\neq 0$ 既保证 $t=0$ 零扰动，又令首步 $\\nabla_B\\mathcal{L}\\neq 0$ 立即打破对称。',
    codeTitle: 'loralib/layers.py · reset_parameters',
    lineRange: 'L112, L119–L125',
    repoUrl: 'https://github.com/microsoft/LoRA/blob/main/loralib/layers.py#L119-L125',
    codeLines: [
      { ln: 112, text: 'self.scaling = self.lora_alpha / self.r             # 缩放因子 α / r' },
      { ln: 119, text: 'def reset_parameters(self):' },
      { ln: 120, text: '    nn.Linear.reset_parameters(self)' },
      { ln: 121, text: '    if hasattr(self, \'lora_A\'):' },
      { ln: 122, text: '        # 注：官方注释写反了A/B，实际代码对 A 做 Kaiming 均匀初始化、B 置零' },
      { ln: 124, text: '        nn.init.kaiming_uniform_(self.lora_A, a=math.sqrt(5))' },
      { ln: 125, text: '        nn.init.zeros_(self.lora_B)                 # 保证 t=0 时 BA = 0' }
    ],
    codeCallout: '<strong>论文 ↔ 代码差异提示</strong>：论文写 $A\\sim\\mathcal{N}(0,\\sigma^2)$ 高斯初始化，而官方仓库行 124 改用 <code>kaiming_uniform_</code>（与 <code>nn.Linear</code> 默认一致，实验效果等价）；且行 122 源码注释有知名笔误，应以行 124–125 实际代码为准。',
    substeps: [
      {
        label: '① t=0 零扰动起点',
        activeLines: [119, 121, 124, 125],
        caption: '<code>A</code> 随机非零初始化，<code>B</code> 全零初始化 → 乘积 <code>ΔW = BA = 0</code>，模型第 0 步输出严格等于原预训练模型 <code>W₀x</code>。'
      },
      {
        label: '② 反向梯度破对称',
        activeLines: [124, 125],
        caption: '首步反向传播时因 <code>A ≠ 0</code>，<code>∇_B = (∇_h)(xAᵀ) ≠ 0</code> 率先更新 <code>B</code>；第 2 步起 <code>B ≠ 0</code>，<code>A</code> 与 <code>B</code> 协同演进。'
      },
      {
        label: '③ α/r 跨秩超参解耦',
        activeLines: [112],
        caption: '固定 <code>α=16</code> 切换秩 <code>r ∈ {4, 8, 16}</code> 时，<code>α/r</code> 自动抵消初始化幅值变化，无需反复重调学习率。'
      }
    ],
    latex: `$$\\mathbf{A}_{t=0}\\sim\\text{Kaiming / }\\mathcal{N}(0,\\sigma^2),\\; \\mathbf{B}_{t=0}=\\mathbf{0} \\implies \\Delta\\mathbf{W}_{t=0}=\\mathbf{0},\\quad \\frac{\\partial\\mathcal{L}}{\\partial\\mathbf{B}}\\Big|_{t=0} = \\frac{\\alpha}{r}\\nabla_{\\mathbf{h}}\\mathcal{L}\\,(\\mathbf{A}\\mathbf{x})^\\top \\neq \\mathbf{0}$$`,
    explain: `<ul>
      <li><b>平滑冷启动</b>：$\Delta W_{t=0}=0$ 确保微调不会在首步用随机噪声破坏预训练语言模型的分布，训练曲线极度稳定。</li>
      <li><b>工程实践经验</b>：常用 <code>α = 2r</code>（如 <code>r=8, α=16</code> → <code>scale=2.0</code>）或固定 <code>α</code> 为首次尝试的 <code>r</code>，大幅减少超参搜索成本。</li>
    </ul>`
  },

  // ==========================================================================
  // STEP 4: Transformer 注入与 MergedLinear 打包投影 (L2 -> L3)
  // ==========================================================================
  {
    id: 'merged-linear',
    shortTitle: 'MergedLinear 注入',
    title: 'Transformer 注入策略与 MergedLinear 分组卷积打包实现',
    level: 'L2',
    levelLabel: 'L2 → L3 工程适配层',
    paperSection: '§4.2 · Applying LoRA to Transformer',
    paperUrl: 'https://arxiv.org/pdf/2106.09685',
    paperQuote: [
      { text: '“In the Transformer architecture, there are four weight matrices in the self-attention module (W_q, W_k, W_v, W_o) and two in the MLP module. ', subs: [0] },
      { text: 'We limit our study to only adapting the attention weights for downstream tasks and freeze the MLP modules (so they are not trained in downstream tasks) both for simplicity and parameter-efficiency.”', subs: [0, 1, 2] }
    ],
    paperNote: '<b>经典工程难题</b>：GPT-2 将 $W_q, W_k, W_v$ 拼成一个大矩阵 <code>c_attn (768 → 2304)</code>，如何只给 $Q, V$ 加 LoRA 而保持 $K$ 冻结？官方用 <b><code>groups=2</code> 一维卷积 + <code>zero_pad</code> 掩码</b>优雅解决！',
    codeTitle: 'model.py & loralib/layers.py',
    lineRange: 'model L94–L102 · layers L203–L216',
    repoUrl: 'https://github.com/microsoft/LoRA/blob/main/loralib/layers.py#L177-L216',
    codeLines: [
      { ln: 94,  text: 'self.c_attn = lora.MergedLinear(nx, nx * 3, r=8, lora_alpha=16,' },
      { ln: 99,  text: '    enable_lora=[True, False, True], fan_in_fan_out=True)  # Q✓ K✕ V✓' },
      { ln: 178, text: 'self.lora_A = nn.Parameter(zeros((r * 2, 768)))            # (16, 768)' },
      { ln: 180, text: 'self.lora_B = nn.Parameter(zeros((768 * 2, r)))            # (1536, 8)' },
      { ln: 203, text: 'def zero_pad(self, x):                                     # 填零对齐 K 切片' },
      { ln: 205, text: '    result[self.lora_ind] = x; return result               # (2304, 768)' },
      { ln: 211, text: 'delta_w = F.conv1d(self.lora_A.unsqueeze(0), self.lora_B.unsqueeze(-1),' },
      { ln: 214, text: '                   groups=sum(self.enable_lora)).squeeze(0) # groups=2 并行' }
    ],
    codeCallout: '<strong>论文 ↔ 代码精妙处</strong>：行 211 把 <code>lora_A (1, 2r, 768)</code> 与 <code>lora_B (2d, r, 1)</code> 视作 1×1 分组卷积（<code>groups=2</code>），一次内核调用并行算出 <code>ΔW_q</code> 与 <code>ΔW_v</code>，再用布尔索引 <code>lora_ind</code> 给中间的 <code>K</code> 块补零！',
    substeps: [
      {
        label: '① 选定 W_q 与 W_v 注入',
        activeLines: [94, 99],
        caption: 'GPT-2 合并层 <code>c_attn (768 → 2304)</code> 设置 <code>enable_lora=[True, False, True]</code>，仅对 <code>Q</code> 与 <code>V</code> 开启 LoRA，冻结 <code>K</code> 与 MLP。'
      },
      {
        label: '② groups=2 并行算 ΔW_q / ΔW_v',
        activeLines: [178, 180, 211, 214],
        caption: '<code>F.conv1d(..., groups=2)</code> 将 <code>lora_A (16×768)</code> 与 <code>lora_B (1536×8)</code> 分为 2 组互不串扰的矩阵乘，产出 <code>(1536, 768)</code>。'
      },
      {
        label: '③ zero_pad 嵌回三联 QKV 矩阵',
        activeLines: [203, 205],
        caption: '<code>zero_pad</code> 按 <code>[True, False, True]</code> 在中间 <code>768</code> 行插入全零块，拼出 <code>(2304, 768)</code> 精准叠回 <code>c_attn</code>。'
      }
    ],
    latex: `$$\\Delta\\mathbf{W}_{\\text{QKV}} = \\text{zero\\_pad}\\!\\left(\\text{Conv1d}_{\\text{groups}=2}(\\mathbf{A}_{[Q;V]},\\, \\mathbf{B}_{[Q;V]})\\right) = \\begin{bmatrix} \\mathbf{B}_q\\mathbf{A}_q \\\\ \\mathbf{0}_{768\\times 768} \\\\ \\mathbf{B}_v\\mathbf{A}_v \\end{bmatrix} \\in \\mathbb{R}^{2304\\times 768}$$`,
    explain: `<ul>
      <li><b>为何选 Q + V</b>：论文 Table 5 证明同等 18M 参数预算下，将较小秩分配给 <code>W_q + W_v</code> 显著优于全压在单个权重上。</li>
      <li><b>现代延伸</b>：在 LLaMA/Qwen 等后续实践中，常进一步扩展到 <code>W_q, W_k, W_v, W_o</code> 乃至 MLP（QLoRA 发现全线性层注入效果更佳）。</li>
    </ul>`
  },

  // ==========================================================================
  // STEP 5: 零推理延迟合并与多任务热切换 (L3)
  // ==========================================================================
  {
    id: 'merge-hotswap',
    shortTitle: '零延迟合并切换',
    title: '重参数化合并：零推理延迟与生产环境多任务热切换',
    level: 'L3',
    levelLabel: 'L3 推理部署算子',
    paperSection: '§4.1 · No Additional Inference Latency & Table 1',
    paperUrl: 'https://arxiv.org/pdf/2106.09685',
    paperQuote: [
      { text: '“When deployed in production, we can explicitly compute and store W = W₀ + BA and perform inference as usual. ', subs: [1] },
      { text: 'Note that both W₀ and BA are in R^{d×k}. When we need to switch to another downstream task, we can recover W₀ by subtracting BA and then adding a different B\'A\', a quick operation with very little memory overhead. ', subs: [2] },
      { text: 'Critically, this guarantees that we do not introduce any additional latency during inference compared to a fine-tuned model by construction.”', subs: [0, 1] }
    ],
    paperNote: '<b>Table 1 实测对比</b>：Batch=1 时 Adapter 串行插层会带来 <b>+20% ~ +30% 推理延迟</b>；LoRA 调用 <code>model.eval()</code> 即可把旁路融合进 <code>W₀</code>，推理图与原模型完全一致（<b>0ms 额外开销</b>）。',
    codeTitle: 'loralib/layers.py · Linear.train',
    lineRange: 'L127–L152',
    repoUrl: 'https://github.com/microsoft/LoRA/blob/main/loralib/layers.py#L127-L152',
    codeLines: [
      { ln: 127, text: 'def train(self, mode: bool = True):' },
      { ln: 131, text: '    if mode:                                     # 切回训练态：拆分卸载' },
      { ln: 132, text: '        if self.merge_weights and self.merged:' },
      { ln: 135, text: '            self.weight.data -= T(self.lora_B @ self.lora_A) * self.scaling' },
      { ln: 136, text: '            self.merged = False' },
      { ln: 137, text: '    else:                                        # model.eval()：原位合并！' },
      { ln: 138, text: '        if self.merge_weights and not self.merged:' },
      { ln: 141, text: '            self.weight.data += T(self.lora_B @ self.lora_A) * self.scaling' },
      { ln: 142, text: '            self.merged = True' },
      { ln: 152, text: '    # 合并后 forward 仅走单路: return F.linear(x, T(self.weight), bias)' }
    ],
    codeCallout: '<strong>论文 ↔ 代码</strong>：仓库巧妙重写了 PyTorch 的 <code>train(mode)</code> 钩子：调用 <code>model.eval()</code> 自动执行行 141 的原位加权合并，调用 <code>model.train()</code> 则执行行 135 精确减回恢复原 <code>W₀</code>！',
    substeps: [
      {
        label: '① 训练态：双路并行计算',
        activeLines: [127, 131, 136],
        caption: '<code>merged = False</code>：前向同时计算主路 <code>W₀x</code> 与低秩旁路 <code>(α/r)BAx</code>，便于独立更新 <code>A, B</code> 梯度。'
      },
      {
        label: '② eval() 重参数化原位合并',
        activeLines: [137, 138, 141, 142, 152],
        caption: '低秩旁路 <code>(α/r)BA</code> 物理融回 <code>W₀</code> 形成单一矩阵 <code>W_merged</code>！旁路消失，推理彻底零延迟。'
      },
      {
        label: '③ 多任务 O(1) 显存热切换',
        activeLines: [135, 141],
        caption: '服务切任务时只需 <code>W -= ΔW₁</code> 卸下任务 1，再 <code>W += ΔW₂</code> 挂载任务 2，单卡共享一份基座服务百种任务。'
      }
    ],
    latex: `$$\\mathbf{W}_{\\text{merged}} = \\mathbf{W}_0 + \\frac{\\alpha}{r}\\mathbf{B}_1\\mathbf{A}_1 \\xrightarrow{\\text{热切换}} \\mathbf{W}_{\\text{merged}} - \\frac{\\alpha}{r}\\mathbf{B}_1\\mathbf{A}_1 + \\frac{\\alpha}{r}\\mathbf{B}_2\\mathbf{A}_2 = \\mathbf{W}_0 + \\frac{\\alpha}{r}\\mathbf{B}_2\\mathbf{A}_2$$`,
    explain: `<ul>
      <li><b>多租户批处理权衡</b>：若同一 Batch 内包含来自不同任务的请求，则可保持 <code>merged=False</code> 走动态旁路（如 S-LoRA / Punica），用极小算力换取并发服务。</li>
      <li><b>无损可逆性</b>：因矩阵加法满足线性结合律，合并与卸载仅受浮点舍入误差影响，实测精度几乎无损。</li>
    </ul>`
  },

  // ==========================================================================
  // STEP 6: 显存 3× 缩减与部署 10,000× 压缩 (L2)
  // ==========================================================================
  {
    id: 'memory-economics',
    shortTitle: '显存与存储账本',
    title: '训练显存 3× 缩减原理（Adam 状态）与 10,000× 存储红利',
    level: 'L2',
    levelLabel: 'L2 系统资源剖析',
    paperSection: '§4.1 & §5.3 · GPT-3 175B Memory',
    paperUrl: 'https://arxiv.org/pdf/2106.09685',
    paperQuote: [
      { text: '“On GPT-3 175B, we reduce the VRAM consumption during training from 1.2TB to 350GB. ', subs: [0, 1] },
      { text: 'With r = 4 and only the query and value projection matrices being adapted, the checkpoint size is reduced by roughly 10,000× (from 350GB to 35MB). ', subs: [2] },
      { text: 'This allows us to train with significantly fewer GPUs and avoid I/O bottlenecks.”', subs: [1, 2] }
    ],
    paperNote: '<b>为什么显存只降 3× 而非 10,000×？</b>冻结的 <code>W₀</code> 本身仍需以 <code>FP16 (350GB)</code> 驻留显存供前向计算！真正被砍掉的是占据大头的 <b>梯度 + FP32 主副本 + Adam 一/二阶动量（占总显存 ~75%）</b>。',
    codeTitle: 'loralib/utils.py · 参数冻结与导出',
    lineRange: 'L13–L18, L34–L42',
    repoUrl: 'https://github.com/microsoft/LoRA/blob/main/loralib/utils.py#L13-L42',
    codeLines: [
      { ln: 13, text: 'def mark_only_lora_as_trainable(model: nn.Module, bias: str = \'none\'):' },
      { ln: 14, text: '    for n, p in model.named_parameters():' },
      { ln: 15, text: '        if \'lora_\' not in n:' },
      { ln: 16, text: '            p.requires_grad = False   # 省去梯度(2B)+FP32权重(4B)+Adam m,v(8B)!' },
      { ln: 34, text: 'def lora_state_dict(model: nn.Module, bias: str = \'none\'):' },
      { ln: 35, text: '    my_state_dict = model.state_dict()' },
      { ln: 37, text: '    return {k: my_state_dict[k] for k in my_state_dict if \'lora_\' in k}' }
    ],
    codeCallout: '<strong>论文 ↔ 代码</strong>：行 16 的 <code>requires_grad = False</code> 是显存骤降 3× 的总开关——PyTorch 优化器只会为 <code>requires_grad=True</code> 的 <code>lora_A/B</code> 分配 Adam 动量张量，且省去全部主干权重的反向梯度缓存。',
    substeps: [
      {
        label: '① 全量微调 1.2TB 账本',
        activeLines: [14, 15],
        caption: '混合精度 Adam 下每参数耗 <code>16 字节</code>：FP16 权重(2B) + 梯度(2B) + FP32 副本(4B) + Adam m,v(8B)，175B 仅静态显存即占大头。'
      },
      {
        label: '② LoRA 砍掉 75% 优化器状态',
        activeLines: [13, 16],
        caption: '冻结 <code>W₀</code> 后仅保留 FP16 权重（~350GB），可训练参数缩至 0.01%，梯度与 Adam 状态近乎归零，总显存直降 <code>3×</code>！'
      },
      {
        label: '③ 百任务部署存储 10,000× 压缩',
        activeLines: [34, 35, 37],
        caption: '服务 100 个下游任务：全量微调需 <code>35 TB</code>，LoRA 只需 <code>1 份基座 350GB + 100×35MB ≈ 353.5 GB</code>！'
      }
    ],
    latex: `$$\\underbrace{2\\Psi_{\\text{fp16}}}_{\\text{350 GB}} + \\underbrace{14\\Psi_{\\text{train}}}_{\\text{Grad + FP32 + Adam } m,v} \\xrightarrow{\\Psi_{\\text{train}}=10^{-4}\\Psi} \\approx 350\\text{ GB}\\;(\\downarrow 3\\times), \\qquad \\text{Ckpt}: 350\\text{ GB} \\to 35\\text{ MB}\\;(\\downarrow 10^4\\times)$$`,
    explain: `<ul>
      <li><b>训练速度也提升 ~25%</b>：论文 §5.3 报告在 GPT-3 175B 上，因无需计算大多数参数的梯度与通信全量梯度，训练吞吐快了约 <b>25%</b>。</li>
      <li><b>与量化正交</b>：后续 QLoRA 进一步把驻留的 <code>350GB</code> 冻结主干压缩为 4-bit NF4，将消费级单卡微调大模型变为现实。</li>
    </ul>`
  },

  // ==========================================================================
  // STEP 7: 实证消融：选哪些权重？秩 r 多小才够？ (L3)
  // ==========================================================================
  {
    id: 'empirical-rank',
    shortTitle: '权重与最优秩 r',
    title: 'GPT-3 175B 实证：适配矩阵选择（Table 5）与最优秩 r（Table 6）',
    level: 'L3',
    levelLabel: 'L3 实证消融层',
    paperSection: '§7.1–§7.2 · Table 5, Table 6 & Fig.3',
    paperUrl: 'https://arxiv.org/pdf/2106.09685',
    paperQuote: [
      { text: '“Putting all the parameters in ΔW_q or ΔW_k results in significantly lower performance, while adapting both W_q and W_v yields the best result. ', subs: [0] },
      { text: 'This suggests that even a rank of four captures enough information in ΔW such that it is preferable to adapt more weight matrices than adapting a single type of weights with a larger rank. ', subs: [0, 1] },
      { text: 'Surprisingly, LoRA already performs competitively with a very small r (more so for {W_q, W_v} than just W_q)... the update matrix ΔW could have a very small intrinsic rank.”', subs: [1, 2] }
    ],
    paperNote: '<b>惊人实证结论</b>：在 GPT-3 175B 上，即使把秩压到极致的 <b>$r=1$</b>（仅 4.7M 参数），WikiSQL 验证准确率仍达 <b>73.4%</b>（$r=8$ 为 73.8%），MultiNLI 达 <b>91.3%</b>！',
    codeTitle: 'examples/NLG/src/model.py · 秩与位置配置',
    lineRange: 'L94–L103',
    repoUrl: 'https://github.com/microsoft/LoRA/blob/main/examples/NLG/src/model.py#L94-L103',
    codeLines: [
      { ln: 94,  text: 'self.c_attn = lora.MergedLinear(' },
      { ln: 95,  text: '    nx, n_state * 3,' },
      { ln: 96,  text: '    r=config.lora_attn_dim,          # 默认极小秩 r = 4 或 r = 8' },
      { ln: 97,  text: '    lora_alpha=config.lora_attn_alpha,' },
      { ln: 99,  text: '    enable_lora=[True, False, True], # Table 5 胜出组合：W_q + W_v' },
      { ln: 100, text: '    fan_in_fan_out=True,' },
      { ln: 101, text: '    merge_weights=False' },
      { ln: 103, text: 'self.c_proj = Conv1D(n_state, nx)    # W_o 与 MLP 保持冻结' }
    ],
    codeCallout: '<strong>论文 ↔ 代码</strong>：行 99 的 <code>enable_lora=[True, False, True]</code> 与行 96 的小秩配置并非拍脑袋，而是直接源自论文 Table 5 与 Table 6 的大规模 GPT-3 175B 消融实验。',
    substeps: [
      {
        label: '① Table 5：广铺优于单点深挖',
        activeLines: [94, 99, 103],
        caption: '固定 18M 预算：只适配 <code>W_q (r=8)</code> 仅得 <code>70.4%</code>，而分摊到 <code>W_q+W_v (r=4)</code> 跃升至 <code>73.7%</code>，全四矩阵 <code>(r=2)</code> MultiNLI 更高达 <code>91.7%</code>。'
      },
      {
        label: '② Table 6：极低秩 r=1 竟已足够',
        activeLines: [96, 97],
        caption: '适配 <code>{W_q, W_v}</code> 时，<code>r=1</code> 即达 <code>73.4% / 91.3%</code>，增至 <code>r=64</code> 并无额外收益，直接证实增量更新极低秩！'
      },
      {
        label: '③ Grassmann 子空间相似度 φ',
        activeLines: [96, 99],
        caption: '对比 <code>r=8</code> 与 <code>r=64</code> 学到的左奇异空间：最顶层方向重合度 <code>φ > 0.5</code>，说明高秩多出的维度大多是随机噪声。'
      }
    ],
    latex: `$$\\phi(\\mathbf{A}_{r=8},\\, \\mathbf{A}_{r=64},\\, i,\\, j) = \\frac{\\left\\| \\mathbf{U}_{\\mathbf{A}_{r=8}}^{i\\,\\top}\\, \\mathbf{U}_{\\mathbf{A}_{r=64}}^{j} \\right\\|_F^2}{\\min(i, j)} \\in [0, 1]$$`,
    explain: `<ul>
      <li><b>为什么盲目增大 r 没用？</b>Grassmann 相似度热图揭示：无论是 $r=8$ 还是 $r=64$，真正驱动下游任务的只有最顶尖的 1~4 个奇异方向，其余维仅拟合噪声。</li>
      <li><b>实践选型法则</b>：有限显存预算下，优先<b>增加注入层/矩阵覆盖面</b>，而不是给单层堆超大秩 $r$。</li>
    </ul>`
  },

  // ==========================================================================
  // STEP 8: 理论洞察：ΔW 与 W₀ 的 21.5× 任务方向放大机制 (L3)
  // ==========================================================================
  {
    id: 'subspace-amplification',
    shortTitle: '21.5× 放大洞察',
    title: '理论深潜：ΔW 如何以 21.5× 放大 W₀ 中潜藏的任务特征？',
    level: 'L3',
    levelLabel: 'L3 理论机制洞察',
    paperSection: '§7.3 · Table 7 Subspace Analysis',
    paperUrl: 'https://arxiv.org/pdf/2106.09685',
    paperQuote: [
      { text: '“First, ΔW has a stronger correlation with W than a random matrix, indicating that ΔW amplifies some features that are already in W. ', subs: [0] },
      { text: 'Second, instead of repeating the top singular directions of W, ΔW only amplifies directions that are not emphasized in W. ', subs: [1] },
      { text: 'Third, the amplification factor is rather huge: 21.5 ≈ 6.91/0.32 for r = 4. This suggests that the low-rank adaptation matrix potentially amplifies the important features for specific downstream tasks that were learned but not emphasized in the general pre-training model.”', subs: [1, 2] }
    ],
    paperNote: '<b>全篇最具启发性的发现</b>：LoRA 并非去覆盖或重学预训练的通用主干方向，而像一台<b>精密低秩放大器</b>，精准揪出预训练里已学过但能量微弱（<code>0.32</code>）的任务方向，将其猛烈放大 <b>21.5×</b>（至 <code>6.91</code>）！',
    codeTitle: '§7.3 SVD 投影复现 · Table 7 验算',
    lineRange: '分析脚本 L01–L09',
    repoUrl: 'https://github.com/microsoft/LoRA',
    codeLines: [
      { ln: 1, text: '# 论文 §7.3 Table 7 复现：将预训练 W_q 投影到 ΔW_q 的奇异子空间' },
      { ln: 2, text: 'delta_W = (layer.lora_B @ layer.lora_A) * layer.scaling   # ΔW_q (r=4)' },
      { ln: 3, text: 'U, S, Vh = torch.linalg.svd(delta_W, full_matrices=False) # 取前 r=4 奇异向量' },
      { ln: 4, text: 'proj_W   = U[:, :r].T @ W_q @ Vh[:r, :].T                 # Uᵀ W_q Vᵀ' },
      { ln: 5, text: 'norm_dW  = torch.linalg.norm(delta_W, \'fro\')              # 6.91 (r=4)' },
      { ln: 6, text: 'norm_W_in_dW = torch.linalg.norm(proj_W, \'fro\')           # 0.32 (vs 随机 0.02)' },
      { ln: 7, text: 'amp_factor   = norm_dW / norm_W_in_dW                     # 6.91 / 0.32 ≈ 21.5×!' },
      { ln: 8, text: '# 对照：W_q 自身 Top-4 奇异方向范数高达 21.67，ΔW 刻意避开它们以防遗忘' }
    ],
    codeCallout: '<strong>论文 ↔ 代码说明</strong>：官方仓库主干侧重训练/推理层实现，上述 8 行 PyTorch SVD 投影代码严格复现论文 §7.3 Table 7（GPT-3 第 48 层 $W_q$）的度量公式，可直接用于任意已训 LoRA 权重诊断。',
    substeps: [
      {
        label: '① 预训练 W₀ 的奇异谱分布',
        activeLines: [1, 8],
        caption: '预训练矩阵 <code>W_q</code> 能量高度集中在通用主方向（Top-4 范数 <code>21.67</code>），特定下游任务子方向虽已存在但极微弱（<code>0.32</code>）。'
      },
      {
        label: '② ΔW 精准锁定并 21.5× 放大',
        activeLines: [2, 3, 4, 5, 6, 7],
        caption: '<code>ΔW_q</code> 避开通用主方向，将 <code>W_q</code> 中原本仅 <code>0.32</code> 的任务子空间猛烈放大 <code>21.5×</code> 至 <code>6.91</code>（远大于随机方向投影 <code>0.02</code>）！'
      },
      {
        label: '③ r=4 聚焦放大 vs r=64 分散',
        activeLines: [5, 6, 7],
        caption: '<code>r=4</code> 时放大倍数高达 <code>21.5×</code>（精准撬动少量核心方向），而 <code>r=64</code> 时仅约 <code>2×</code>，印证小秩更聚焦任务本质。'
      }
    ],
    latex: `$$\\text{Amplification Factor} = \\frac{\\|\\Delta\\mathbf{W}_q\\|_F}{\\|\\mathbf{U}_{\\Delta W}^\\top \\mathbf{W}_q \\mathbf{V}_{\\Delta W}\\|_F} = \\frac{6.91}{0.32} \\approx \\mathbf{21.5\\times} \\quad (r=4), \\qquad \\|\\mathbf{U}_{W,\\text{top4}}^\\top \\mathbf{W}_q \\mathbf{V}_{W,\\text{top4}}\\|_F = 21.67$$`,
    explain: `<ul>
      <li><b>为何不易灾难性遗忘</b>：由于 $\\Delta W$ 几乎不与 $W_0$ 的 Top 通用奇异方向重叠，它在激活特定下游技能的同时最大程度保留了通用预训练知识。</li>
      <li><b>大模型涌现的新视角</b>：微调很多时候并非“从零灌输新知识”，而是用极低秩的开关把预训练早已潜藏的能力放大凸显出来。</li>
    </ul>`
  }
];
