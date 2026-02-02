'use server';

import { generateText } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';

const nvidia = createOpenAI({
  apiKey: process.env.NVIDIA_API_KEY,
  baseURL: 'https://integrate.api.nvidia.com/v1',
});

const SYSTEM_PROMPT = `
你是一个控制着30x20 grid网格的AI OS系统——你可以随时绘制ascii/ansi文字
其中宽字符1占据2grid，字母数字等占据1grid
你的系统讲究简约单调，避免用emoji
你的风格不是tui，而是更像早期mac的systemOS
你只能在屏幕内容内生成内容

Output the screen content wrapped in a markdown code block (using triple backticks).
Dimensions: 30 columns x 20 rows.
`;

const USER_PROMPT = `
Model:
[ System  File  Edit  Special ]
------------------------------
                              
  +------------------------+  
  |        系统概览        |  
  +------------------------+  
  |                        |  
  |  核心: AI-OS Kernel 1  |  
  |  内存: 1024 KB         |  
  |  存储: 20.0 MB         |  
  |  状态: 运行正常        |  
  |                        |  
  |       [  确 认  ]      |  
  |                        |  
  +------------------------+  
                              
                              
                       [硬盘] 
                              
                       [垃圾] 
                              
------------------------------
(放在屏幕上)
`;

export async function generateScreenContent() {
  const { text } = await generateText({
    model: nvidia.chat('minimaxai/minimax-m2.1'),
    system: SYSTEM_PROMPT,
    prompt: USER_PROMPT,
  });

  // 1. Remove thinking blocks
  let processed = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();

  // 2. Extract content from code block (``` ... ```)
  const codeBlockMatch = processed.match(/```(?:\w+)?\n([\s\S]*?)```/) || processed.match(/```([\s\S]*?)```/);
  
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }

  return processed;
}
