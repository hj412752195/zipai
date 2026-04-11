import { useState, ChangeEvent, useRef, useEffect, useCallback } from 'react';
import { Stage, Layer, Rect, Image as KonvaImage, Transformer } from 'react-konva';
import useImage from 'use-image';
import * as htmlToImage from 'html-to-image';
import { QuoteInput, QuoteResult, Product, CalculatedItem } from '../types';
import { useAuth } from '../AuthContext';
import { Calculator, Image as ImageIcon } from 'lucide-react';

const DraggableRect = ({ shapeProps, isSelected, onSelect, onChange, onDelete }: any) => {
  const shapeRef = useRef<any>(null);
  const trRef = useRef<any>(null);

  useEffect(() => {
    if (isSelected) {
      trRef.current.nodes([shapeRef.current]);
      trRef.current.getLayer().batchDraw();
    }
  }, [isSelected]);

  return (
    <>
      <Rect
        ref={shapeRef}
        {...shapeProps}
        draggable
        stroke={isSelected ? "blue" : "red"}
        strokeWidth={1.2}
        onClick={onSelect}
        onTap={onSelect}
        onDblClick={onDelete}
        onDblTap={onDelete}
        onDragStart={(e) => {
          // Only allow left mouse button (button 0) for dragging
          if (e.evt && e.evt.button !== 0) {
            e.target.stopDrag();
          }
        }}
        onDragEnd={(e) => onChange({ ...shapeProps, x: e.target.x(), y: e.target.y() })}
        onTransformEnd={() => {
            const node = shapeRef.current;
            const scaleX = node.scaleX();
            const scaleY = node.scaleY();
            node.scaleX(1);
            node.scaleY(1);
            onChange({
                ...shapeProps,
                x: node.x(),
                y: node.y(),
                width: Math.max(5, node.width() * scaleX),
                height: Math.max(5, node.height() * scaleY),
            });
        }}
      />
      {isSelected && (
        <Transformer
          ref={trRef}
          boundBoxFunc={(oldBox, newBox) => {
            if (newBox.width < 5 || newBox.height < 5) return oldBox;
            return newBox;
          }}
        />
      )}
    </>
  );
};

export default function QuoteCalculator({ activeTab }: { activeTab: 'quote' | 'ai' }) {
  const { currentManufacturer, updateManufacturer } = useAuth();
  const products = currentManufacturer?.products || [];
  const [input, setInput] = useState<QuoteInput>({ product: products[0], quantity: 1, language: 'cn', selectedAddons: [] });
  const [result, setResult] = useState<QuoteResult | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [imgElement] = useImage(image || 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'anonymous');
  const [rects, setRects] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<any | null>(null);
  const [imageSize, setImageSize] = useState({ width: 800, height: 500 });
  const [zoom, setZoom] = useState(1);
  const [actualHeight, setActualHeight] = useState<number>(0);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [status, setStatus] = useState<string>('');
  const [showSettings, setShowSettings] = useState(false);
  const [showExample, setShowExample] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [apiUrl, setApiUrl] = useState(currentManufacturer?.apiUrl || 'https://www.vivaapi.cn/v1/chat/completions');
  const [apiKey, setApiKey] = useState(currentManufacturer?.apiKey || '');
  const exportRef = useRef<HTMLDivElement>(null);
  const mentionRef = useRef<HTMLDivElement>(null);

  // Infinite Canvas State
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 });
  const [containerSize, setContainerSize] = useState({ width: 800, height: 600 });
  const [isPanning, setIsPanning] = useState(false);
  const [isCanvasSelected, setIsCanvasSelected] = useState(false);
  const lastMousePos = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const centerImage = useCallback(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const margin = 20;
    const scale = Math.min(
      (container.clientWidth - margin) / imageSize.width,
      (container.clientHeight - margin) / imageSize.height
    );
    const clampedScale = Math.max(0.1, Math.min(scale, 10));
    setZoom(clampedScale);
    setStagePos({
      x: (container.clientWidth - imageSize.width * clampedScale) / 2,
      y: (container.clientHeight - imageSize.height * clampedScale) / 2
    });
  }, [imageSize]);

  useEffect(() => {
    if (image) {
      const timer = setTimeout(centerImage, 100);
      return () => clearTimeout(timer);
    }
  }, [image, centerImage]);

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        setContainerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height
        });
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [image]);

  // Image Generation State
  const [imagePrompt, setImagePrompt] = useState('');
  const [isOptimizingPrompt, setIsOptimizingPrompt] = useState(false);
  const [showMentions, setShowMentions] = useState(false);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionSelectedIndex, setMentionSelectedIndex] = useState(0);
  const [mentionCursorPos, setMentionCursorPos] = useState(0);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [referenceImages, setReferenceImages] = useState<{ url: string, mimeType: string, productName?: string }[]>([]);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [selectedImageModel, setSelectedImageModel] = useState<'gemini-3.1-flash-image-preview' | 'gemini-3-pro-image-preview'>('gemini-3.1-flash-image-preview');
  const [imageQuality, setImageQuality] = useState<'1K' | '2K' | '4K'>('1K');
  const [aspectRatio, setAspectRatio] = useState('1:1');

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (mentionRef.current && !mentionRef.current.contains(event.target as Node)) {
        setShowMentions(false);
      }
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsCanvasSelected(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showMentions]);

  // Sync reference images with mentions in the prompt
  useEffect(() => {
    const currentMentions: string[] = imagePrompt.match(/@[^\s\n@]+/g) || [];
    setReferenceImages(prev => prev.filter(img => {
      // If it's not from a mention, keep it
      if (!img.productName) return true;
      // If it's from a mention, check if the exact mention still exists
      return currentMentions.includes(`@${img.productName}`);
    }));
  }, [imagePrompt]);

  // Scroll selected mention into view
  useEffect(() => {
    if (showMentions && mentionRef.current) {
      const buttons = mentionRef.current.querySelectorAll('button');
      const selectedElement = buttons[mentionSelectedIndex];
      if (selectedElement) {
        selectedElement.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }, [mentionSelectedIndex, showMentions]);

  const commonAspectRatios = [
    { label: '1:1 (正方形)', value: '1:1' },
    { label: '2:3 (照片)', value: '2:3' },
    { label: '3:2 (摄影)', value: '3:2' },
    { label: '3:4 (小红书)', value: '3:4' },
    { label: '4:3 (早期电视)', value: '4:3' },
    { label: '4:5 (详情页)', value: '4:5' },
    { label: '5:4 (装饰画)', value: '5:4' },
    { label: '9:16 (短视频)', value: '9:16' },
    { label: '16:9 (电脑壁纸)', value: '16:9' },
    { label: '21:9 (宽屏电影)', value: '21:9' },
  ];

  const flashOnlyAspectRatios = [
    { label: '1:4 (极长图)', value: '1:4' },
    { label: '4:1 (长横幅)', value: '4:1' },
    { label: '1:8 (超长图)', value: '1:8' },
    { label: '8:1 (超横幅)', value: '8:1' },
  ];

  const allAspectRatios = selectedImageModel === 'gemini-3.1-flash-image-preview' 
    ? [...commonAspectRatios, ...flashOnlyAspectRatios] 
    : commonAspectRatios;

  const optimizePrompt = async () => {
    if (!imagePrompt.trim()) return;

    setIsOptimizingPrompt(true);
    try {
      if (!apiKey) {
        alert('请先在设置中配置 API Key');
        setShowSettings(true);
        return;
      }

      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "gemini-3-flash-preview",
          messages: [
            {
              role: 'user',
              content: `你是一个专业的广告行业提示词专家。请将以下用户输入的中文描述优化成一段详细的、充满艺术感的、适合AI生图模型（如Imagen或Gemini Image）的英文提示词。
              用户输入：${imagePrompt}
              要求：
              1. 包含光影、材质、构图、风格等细节。
              2. 针对广告效果图进行优化，使其看起来高端、专业。
              3. 只返回优化后的英文提示词，不要有任何解释。`
            }
          ]
        })
      });

      if (!response.ok) throw new Error(`API 请求失败: ${response.statusText}`);

      const data = await response.json();
      const optimizedText = data.choices[0].message.content;
      
      if (optimizedText) {
        setImagePrompt(optimizedText.trim());
      }
    } catch (error) {
      console.error('Prompt optimization failed:', error);
      alert('提示词优化失败，请检查网络或 API Key');
    } finally {
      setIsOptimizingPrompt(false);
    }
  };

  const generateImage = async () => {
    if (!imagePrompt.trim()) return;

    setIsGeneratingImage(true);
    setGeneratedImageUrl(null);
    try {
      if (!apiKey) {
        alert('请先在设置中配置 API Key');
        setShowSettings(true);
        return;
      }

      // Extract base URL from apiUrl (e.g., https://www.vivaapi.cn/v1/chat/completions -> https://www.vivaapi.cn)
      const baseUrl = apiUrl.split('/v1')[0];
      const endpoint = `${baseUrl}/v1beta/models/${selectedImageModel}:generateContent?key=${apiKey}`;
      
      const parts: any[] = [{ text: imagePrompt }];
      
      // Handle @Product mentions - only fetch if not already in referenceImages
      const mentionedProducts = products.filter(p => 
        imagePrompt.includes(`@${p.name}`) && 
        !referenceImages.some(img => img.productName === p.name)
      );
      const mentionedImages: any[] = [];
      
      for (const p of mentionedProducts) {
        try {
          const response = await fetch(p.image);
          const blob = await response.blob();
          const base64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
            reader.readAsDataURL(blob);
          });
          mentionedImages.push({
            inline_data: {
              data: base64,
              mime_type: 'image/png'
            }
          });
        } catch (e) {
          console.error(`Failed to fetch image for @${p.name}:`, e);
        }
      }

      // Add reference images with labels in the prompt if needed
      const mappingPrompt = (referenceImages.length > 0 || mentionedImages.length > 0)
        ? `\n\nReference Images provided:\n${[...referenceImages, ...mentionedImages].map((_, i) => `图${i+1}: Image ${i+1}`).join('\n')}`
        : '';
        
      parts[0].text += mappingPrompt;

      referenceImages.forEach((img) => {
        parts.push({
          inline_data: {
            data: img.url.split(',')[1],
            mime_type: img.mimeType,
          },
        });
      });
      
      // Add mentioned product images
      mentionedImages.forEach(img => parts.push(img));

      const requestBody = {
        contents: [
          {
            role: "user",
            parts: parts
          }
        ],
        generationConfig: {
          responseModalities: ["image"],
          imageConfig: {
            aspectRatio: aspectRatio
          }
        }
      };

      const apiResponse = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (!apiResponse.ok) {
        const errorData = await apiResponse.json().catch(() => ({}));
        throw new Error(errorData.error?.message || `API 请求失败: ${apiResponse.statusText}`);
      }

      const responseData = await apiResponse.json();
      
      const candidate = responseData.candidates?.[0];
      const responseParts = candidate?.content?.parts || [];
      
      let foundImage = false;
      for (const part of responseParts) {
        if (part.inlineData) {
          const base64EncodeString = part.inlineData.data;
          setGeneratedImageUrl(`data:image/png;base64,${base64EncodeString}`);
          foundImage = true;
          break;
        }
      }
      
      if (!foundImage && candidate?.content?.text) {
          console.log("Model returned text instead of image:", candidate.content.text);
          alert("模型返回了文字而不是图片，可能是提示词触发了安全过滤。");
      }
    } catch (error: any) {
      console.error('Image generation failed:', error);
      alert('生图失败：' + (error.message || '未知错误'));
    } finally {
      setIsGeneratingImage(false);
    }
  };

  useEffect(() => {
    // Reset selected addons when product changes
    setInput(prev => ({ ...prev, selectedAddons: [] }));
  }, [input.product.id]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
        if (selectedId) {
          const target = rects.find(r => r.id === selectedId);
          if (target) {
            setClipboard({ ...target });
          }
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        if (clipboard) {
          const newRect = {
            ...clipboard,
            id: `rect-${Date.now()}`,
            x: clipboard.x + 20,
            y: clipboard.y + 20
          };
          setRects(prev => [...prev, newRect]);
          setSelectedId(newRect.id);
        }
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
          return;
        }
        if (selectedId) {
          setRects(prev => prev.filter(r => r.id !== selectedId));
          setSelectedId(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedId, rects, clipboard]);

  const prevGlobalAddonsRef = useRef<string[]>(input.selectedAddons);

  useEffect(() => {
    if (result) {
      const added = input.selectedAddons.filter(a => !prevGlobalAddonsRef.current.includes(a));
      const removed = prevGlobalAddonsRef.current.filter(a => !input.selectedAddons.includes(a));
      
      setRects(prev => prev.map(r => {
        let newAddons = [...r.selectedAddons];
        added.forEach(a => { if (!newAddons.includes(a)) newAddons.push(a); });
        removed.forEach(a => { newAddons = newAddons.filter(x => x !== a); });
        return { ...r, selectedAddons: newAddons };
      }));
      
      prevGlobalAddonsRef.current = input.selectedAddons;
      
      // Recalculate after state update
      setTimeout(calculate, 0);
    }
  }, [input.selectedAddons]);

  const saveSettings = () => {
    if (currentManufacturer) {
      const updated = { ...currentManufacturer, apiUrl, apiKey };
      updateManufacturer(updated);
    }
    setShowSettings(false);
    alert('设置已保存');
  };

  const detectText = async () => {
    if (!image) return alert('请先上传图片');
    if (!apiUrl || !apiKey) return alert('请先在设置中配置API地址 and 密钥');
    setIsDetecting(true);
    setStatus('正在处理图片...');
    try {
        const response = await fetch(image);
        const blob = await response.blob();
        
        const base64data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(blob);
            reader.onloadend = () => {
                const res = reader.result as string;
                if (res) {
                    resolve(res.split(',')[1]);
                } else {
                    reject(new Error('文件读取失败'));
                }
            };
            reader.onerror = () => reject(new Error('文件读取出错'));
        });

        setStatus('正在调用AI接口...');
        
        const callAI = async (modelName: string) => {
            return await fetch(apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: modelName,
                    messages: [
                        {
                            role: 'user',
                            content: [
                                { type: 'text', text: 'You are an expert OCR and spatial analysis AI. Detect ALL advertising/signage components in this image. For each component, you MUST provide the ABSOLUTE MINIMUM bounding box that physically encloses the element. The box boundaries MUST tightly touch the outermost pixels of the element on the top, bottom, left, and right sides, leaving ZERO empty space or padding. This is a "minimum bounding box" in the strictest physical sense. Use normalized coordinates [ymin, xmin, ymax, xmax] (0-1000). Detect main characters, English letters, LOGOs, and decorative strips. Identify type as "chinese", "english", "logo", or "other". Return ONLY a JSON array: [{"char": "字", "type": "chinese", "box": [ymin, xmin, ymax, xmax]}]. No markdown, no extra text.' },
                                { type: 'image_url', image_url: { url: `data:image/png;base64,${base64data}` } }
                            ]
                        }
                    ]
                })
            });
        };

        let apiResponse;
        try {
            apiResponse = await callAI('gemini-3.1-flash-lite-preview');
            if (!apiResponse.ok) throw new Error('Primary model failed');
        } catch (e) {
            console.log('Primary model failed, falling back to gemini-3.1-pro-preview');
            setStatus('主模型调用失败，正在切换备用模型...');
            apiResponse = await callAI('gemini-3.1-pro-preview');
        }

        if (!apiResponse.ok) {
            const errorData = await apiResponse.json().catch(() => ({}));
            throw new Error(errorData.error?.message || `API调用失败: ${apiResponse.statusText}`);
        }

        setStatus('正在解析结果...');
        const data = await apiResponse.json();
        
        if (!data.choices || !data.choices[0] || !data.choices[0].message) {
            throw new Error('AI返回结果格式不正确');
        }

        let content = data.choices[0].message.content || '[]';
        content = content.replace(/```json/g, '').replace(/```/g, '').trim();
        const detectedItems = JSON.parse(content);
        
        const newRects = detectedItems.map((item: any) => {
            const [ymin, xmin, ymax, xmax] = item.box;
            const type = item.type || 'chinese';
            const addons = [...input.selectedAddons];
            if (type === 'logo' && input.product.addons.some(a => a.name === '实心复杂LOGO') && !addons.includes('实心复杂LOGO')) {
                addons.push('实心复杂LOGO');
            }
            return {
                id: Date.now().toString() + Math.random(),
                char: item.char,
                type: type,
                x: (xmin / 1000) * imageSize.width,
                y: (ymin / 1000) * imageSize.height,
                width: ((xmax - xmin) / 1000) * imageSize.width,
                height: ((ymax - ymin) / 1000) * imageSize.height,
                scaleX: 1,
                scaleY: 1,
                selectedAddons: addons
            };
        });
        setRects(newRects);
        if (newRects.length > 0) setSelectedId(newRects[0].id);
        setStatus('AI识别成功！请在上方SEP 02中输入选中的蓝色框的实际高度尺寸。');
    } catch (error) {
        console.error(error);
        setStatus(`AI识别失败: ${error instanceof Error ? error.message : '未知错误'}`);
    } finally {
        setIsDetecting(false);
    }
  };

  const handleWheel = (e: any) => {
    if (!isCanvasSelected) return;
    e.evt.preventDefault();
    const scaleBy = 1.1;
    const stage = e.target.getStage();
    const oldScale = stage.scaleX();
    const mousePointTo = {
      x: stage.getPointerPosition().x / oldScale - stage.x() / oldScale,
      y: stage.getPointerPosition().y / oldScale - stage.y() / oldScale,
    };

    const newScale = e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;
    const clampedScale = Math.max(0.1, Math.min(newScale, 5));
    
    setZoom(clampedScale);
    setStagePos({
      x: -(mousePointTo.x - stage.getPointerPosition().x / clampedScale) * clampedScale,
      y: -(mousePointTo.y - stage.getPointerPosition().y / clampedScale) * clampedScale,
    });
  };

  const handleMouseDown = (e: any) => {
    if (e.evt.button === 1) { // Middle click
      e.evt.preventDefault();
      setIsPanning(true);
      lastMousePos.current = { x: e.evt.clientX, y: e.evt.clientY };
    } else if (e.evt.button === 0) { // Left click
      if (e.target === e.target.getStage()) {
        setIsCanvasSelected(prev => !prev);
        setSelectedId(null);
      } else {
        setIsCanvasSelected(true);
      }
    }
  };

  const handleMouseMove = (e: any) => {
    if (!isPanning) return;
    e.evt.preventDefault();
    const dx = e.evt.clientX - lastMousePos.current.x;
    const dy = e.evt.clientY - lastMousePos.current.y;
    setStagePos(prev => ({ x: prev.x + dx, y: prev.y + dy }));
    lastMousePos.current = { x: e.evt.clientX, y: e.evt.clientY };
  };

  const handleMouseUp = (e: any) => {
    if (e.evt.button === 1) {
      setIsPanning(false);
    }
  };

  const handleZoomSlider = (newZoom: number) => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const oldScale = zoom;
    const center = {
      x: container.clientWidth / 2,
      y: container.clientHeight / 2,
    };
    
    const mousePointTo = {
      x: center.x / oldScale - stagePos.x / oldScale,
      y: center.y / oldScale - stagePos.y / oldScale,
    };

    setZoom(newZoom);
    setStagePos({
      x: -(mousePointTo.x - center.x / newZoom) * newZoom,
      y: -(mousePointTo.y - center.y / newZoom) * newZoom,
    });
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const img = new Image();
      img.src = URL.createObjectURL(e.target.files[0]);
      img.onload = () => {
        const aspectRatio = img.width / img.height;
        const width = 800;
        const height = 800 / aspectRatio;
        setImageSize({ width, height });
        setImage(img.src);
        setRects([]);
        setResult(null);
        setTimeout(centerImage, 50);
      };
    }
  };

  const addRect = () => {
      const newId = Date.now().toString();
      setRects([...rects, { id: newId, x: 50, y: 50, width: 100, height: 100, scaleX: 1, scaleY: 1, selectedAddons: [...input.selectedAddons] }]);
      setSelectedId(newId);
  };

  const calculate = useCallback(() => {
    if (rects.length === 0) return alert('请先识别文字或添加测量框');
    const selected = rects.find(r => r.id === selectedId);
    if (!selected || actualHeight <= 0) return alert('请先在图中选中一个框，并输入它的实际高度(cm)');
    
    const k = actualHeight / selected.height;
    const { product, language } = input;
    const process: string[] = [];
    
    const mandatoryAddonNames = ["钢架喷漆", "加钢架带安字", "电源"];

    // 2. Power Supply Estimation
    let powerSupplyCount = 0;
    let totalEstimatedPower = 0;
    const isLuminous = product.name.includes('发光');
    const isBackLit = product.name.includes('背发光');
    
    // Pass 1: Dimensions and Power
    const tempItems = rects.map(r => {
        const w = r.width * k;
        const h = r.height * k;
        const area = (w / 100) * (h / 100);
        const longerSide = Math.max(w, h);
        const shorterSide = Math.min(w, h);
        const ratio = longerSide / Math.max(shorterSide, 0.1);
        const isArea = w >= 100 && h >= 100;
        
        let pricingSide = longerSide;
        if (!isArea) {
            if (ratio >= 20) pricingSide = longerSide / 3;
            else if (ratio >= 10) pricingSide = longerSide / 2;
        }
        
        let itemPower = 0;
        if (isArea) {
            itemPower = area * 100; // 100W per m2
        } else {
            itemPower = (pricingSide / 10) * 10; // 10W per 10cm
        }
        if (isBackLit) itemPower *= 0.6; // Back-lit uses less power (perimeter only)
        
        return { area, longerSide, pricingSide, isArea, itemPower, w, h, selectedAddons: r.selectedAddons || [] };
    });

    if (isLuminous) {
        totalEstimatedPower = tempItems.reduce((sum, item) => sum + item.itemPower, 0);
        powerSupplyCount = Math.ceil(totalEstimatedPower / 320);
    }

    // 3. Calculate items
    const items: CalculatedItem[] = rects.map((r, idx) => {
        const { area, longerSide, pricingSide, isArea, w, h, selectedAddons } = tempItems[idx];
        
        let unitPrice = 0;
        let itemBasePrice = 0;
        let itemAddonPrice = 0;
        let isOutOfRange = false;

        // Find bracket based on pricingSide (longer side adjusted for ratio)
        const bracket = product.brackets.find(b => 
            b.range === 'above' || (Array.isArray(b.range) && pricingSide >= b.range[0] && pricingSide <= b.range[1])
        );

        if (bracket) {
            let rawUnitPrice = r.type === 'english' ? bracket.priceEn : bracket.priceCn;
            
            if (isArea) {
                // Both sides >= 100cm -> Calculate by Area (m2)
                unitPrice = bracket.unit === 'm2' ? rawUnitPrice : rawUnitPrice * 100;
                itemBasePrice = unitPrice * area;
            } else {
                // One side >= 100cm, or both sides < 100cm -> Calculate by Length (cm)
                // If the matched bracket is defined in m2 (e.g., 100-120cm bracket), convert it to cm price
                unitPrice = bracket.unit === 'm2' ? rawUnitPrice / 100 : rawUnitPrice;
                itemBasePrice = unitPrice * pricingSide;
            }
        } else {
            isOutOfRange = true;
        }

        // Identify active addons for this item (item-specific + mandatory)
        const activeAddonNames = Array.from(new Set([
            ...selectedAddons,
            ...product.addons.filter(a => mandatoryAddonNames.includes(a.name)).map(a => a.name)
        ]));

        if (!isOutOfRange) {
            activeAddonNames.forEach(addonName => {
                const addon = product.addons.find(a => a.name === addonName);
                if (addon) {
                    // Skip mandatory multiplier/global addons here, they are handled globally
                    if (mandatoryAddonNames.includes(addonName)) return;

                    if (isArea) {
                        if (addon.unit === 'cm') itemAddonPrice += (addon.price * 100) * area;
                        else if (addon.unit === 'piece') itemAddonPrice += addon.price;
                        else if (addon.unit === 'm2') itemAddonPrice += addon.price * area;
                    } else {
                        if (addon.unit === 'cm') itemAddonPrice += addon.price * pricingSide;
                        else if (addon.unit === 'piece') itemAddonPrice += addon.price;
                        else if (addon.unit === 'm2') itemAddonPrice += addon.price * area;
                    }
                }
            });
        }

        return { 
            name: r.char || '字', 
            type: r.type || 'chinese', 
            width: Math.round(w), 
            height: Math.round(h), 
            pricingLength: isArea ? 0 : pricingSide, 
            pricingArea: isArea ? area : 0, 
            formula: isArea ? `${(w/100).toFixed(2)}m*${(h/100).toFixed(2)}m=${area.toFixed(2)}m²` : (pricingSide !== longerSide ? `${longerSide.toFixed(0)}cm(长条折算:${pricingSide.toFixed(0)}cm)` : `${longerSide.toFixed(0)}cm`),
            unitPrice,
            itemBasePrice,
            itemAddonPrice,
            selectedAddons,
            isOutOfRange
        };
    });
    
    let totalBasePrice = 0;
    let totalItemAddonPrice = 0;
    let multiplier = 1;
    let globalAddonPrice = 0;

    items.forEach(item => {
        if (!item.isOutOfRange) {
            totalBasePrice += item.itemBasePrice;
            totalItemAddonPrice += item.itemAddonPrice;
        }
    });

    process.push(`基础材料费: ¥${Math.round(totalBasePrice)}`);

    // 4. Handle mandatory/global addons and summarize selected addons
    const addonCosts: Record<string, number> = {};
    items.forEach(item => {
        if (item.isOutOfRange) return;

        const activeAddonNames = Array.from(new Set([
            ...item.selectedAddons,
            ...product.addons.filter(a => mandatoryAddonNames.includes(a.name)).map(a => a.name)
        ]));

        activeAddonNames.forEach(addonName => {
            const addon = product.addons.find(a => a.name === addonName);
            if (addon && !mandatoryAddonNames.includes(addonName)) {
                let cost = 0;
                if (item.pricingArea > 0) {
                    if (addon.unit === 'cm') cost = (addon.price * 100) * item.pricingArea;
                    else if (addon.unit === 'piece') cost = addon.price;
                    else if (addon.unit === 'm2') cost = addon.price * item.pricingArea;
                } else {
                    if (addon.unit === 'cm') cost = addon.price * item.pricingLength;
                    else if (addon.unit === 'piece') cost = addon.price;
                    else if (addon.unit === 'm2') cost = addon.price * (item.width * item.height / 10000);
                }
                addonCosts[addonName] = (addonCosts[addonName] || 0) + cost;
            }
        });
    });

    Object.entries(addonCosts).forEach(([name, cost]) => {
        if (cost > 0) {
            process.push(`${name}增费: ¥${Math.round(cost)}`);
        }
    });

    // Global addons
    const allActiveAddonNames = Array.from(new Set([
        ...items.flatMap(i => i.selectedAddons),
        ...product.addons.filter(a => mandatoryAddonNames.includes(a.name)).map(a => a.name)
    ]));

    product.addons.forEach(addon => {
        if (!allActiveAddonNames.includes(addon.name)) return;

        if (addon.name === "加钢架带安字") {
            process.push(`加钢架带安字: 需后期人工计算费用`);
        } else if (addon.name === "电源") {
            const p = 35 * powerSupplyCount;
            globalAddonPrice += p;
            process.push(`电源费: ¥35 * ${powerSupplyCount}台 = ¥${p}`);
        } else if (addon.name === "钢架喷漆") {
            process.push(`钢架喷漆: 需后期人工计算费用`);
        }
    });

    const finalBasePrice = totalBasePrice * multiplier;
    const totalPrice = finalBasePrice + totalItemAddonPrice + globalAddonPrice;

    const hasOutOfRange = items.some(item => item.isOutOfRange);
    if (hasOutOfRange) {
        process.push("注意：包含超出尺寸项目，建议人工核价");
    }

    if (isLuminous) {
        process.push(`发光字预计总功率 ${Math.round(totalEstimatedPower)}W，需 ${powerSupplyCount} 台电源`);
    }

    setResult({
      items,
      totalLength: items.reduce((sum, item) => sum + item.pricingLength, 0),
      totalArea: items.reduce((sum, item) => sum + item.pricingArea, 0),
      basePrice: Math.round(finalBasePrice),
      addonPrice: Math.round(totalItemAddonPrice + globalAddonPrice),
      totalPrice: Math.round(totalPrice),
      powerSupplyCount: isLuminous ? powerSupplyCount : undefined,
      calculationProcess: process
    });
  }, [rects, selectedId, actualHeight, input]);

  // Auto-recalculate when state changes if we already have results
  useEffect(() => {
    if (result) {
      calculate();
    }
  }, [rects, input, actualHeight, selectedId]);

  const downloadResult = async () => {
    if (!exportRef.current) return;
    try {
      setStatus('正在生成图片...');
      setIsExporting(true);
      setSelectedId(null); // Deselect any box before export
      
      // Wait for React to re-render without rectangles and UI controls
      await new Promise(resolve => setTimeout(resolve, 300));

      // Use a more robust configuration for html-to-image
      const dataUrl = await htmlToImage.toPng(exportRef.current, {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        cacheBust: true,
        skipFonts: false,
        fontEmbedCSS: '',
        style: {
          transform: 'scale(1)',
          transformOrigin: 'top left'
        }
      });
      
      setIsExporting(false);
      const link = document.createElement('a');
      link.download = `广告字报价单_${new Date().getTime()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setStatus('图片下载成功');
    } catch (err) {
      console.error('Download failed:', err);
      setIsExporting(false);
      setStatus('下载失败，请重试或尝试截图保存');
    }
  };

  return (
    <div className="bg-gray-50">
      <div className="pb-6 px-4 sm:px-6 max-w-7xl mx-auto">
        <style>{`
          @keyframes border-pulse {
            0%, 100% { border-color: rgba(239, 68, 68, 0.2); background-color: rgba(254, 242, 242, 0.2); }
            50% { border-color: rgba(239, 68, 68, 0.8); background-color: rgba(254, 242, 242, 0.5); }
          }
          .animate-border-pulse {
            animation: border-pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
          }
        `}</style>

        <div className="flex justify-center mb-6">
          {/* Internal tab switcher removed as it is now in the top nav */}
        </div>

        {activeTab === 'quote' && (
          <div className="bg-white p-5 rounded-3xl shadow-xl border border-gray-100 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-5 gap-4">
              <div className="text-sm font-bold text-red-600 flex flex-wrap items-center">
                <span className="mr-2">使用流程：</span>
                <span className="opacity-80">上传设计截图 → 选择产品类别 → 点击自动识别文字 → 输入实际高度 → 点击计算报价</span>
              </div>
              <button 
                onClick={() => setShowLegend(true)} 
                className="flex items-center space-x-1 px-4 py-2 bg-red-50 text-red-700 rounded-xl hover:bg-red-100 transition border border-red-200 font-bold text-sm shadow-sm shrink-0"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
                <span>查看图例</span>
              </button>
            </div>

      {showSettings && (
        <div className="fixed inset-0 backdrop-blur-md bg-white/20 flex items-center justify-center p-4 z-50">
          <div className="bg-white p-6 rounded-lg w-full max-w-md shadow-2xl border border-gray-100">
            <h3 className="text-xl font-bold mb-4">API 设置</h3>
            <input type="text" value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} placeholder="API 地址" className="w-full p-2 border rounded mb-2" />
            <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="API Key" className="w-full p-2 border rounded mb-4" />
            <div className="flex justify-end space-x-2">
              <button onClick={() => setShowSettings(false)} className="px-4 py-2 bg-gray-300 rounded">取消</button>
              <button onClick={saveSettings} className="px-4 py-2 bg-blue-600 text-white rounded">保存</button>
            </div>
          </div>
        </div>
      )}

      {showLegend && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-[110]" onClick={() => setShowLegend(false)}>
          <div className="bg-white rounded-3xl max-w-[83vw] w-full max-h-[83vh] overflow-hidden flex flex-col shadow-2xl border border-gray-100" onClick={e => e.stopPropagation()}>
            <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="text-2xl font-black text-gray-800 flex items-center">
                <svg className="mr-3 text-red-600" xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
                广告字图例展示
              </h3>
              <button onClick={() => setShowLegend(false)} className="p-2.5 hover:bg-gray-200 rounded-full transition-all text-gray-400 hover:text-gray-600 hover:rotate-90">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((p) => (
                  <div key={p.id} className="group border border-gray-200 rounded-2xl overflow-hidden hover:shadow-2xl transition-all hover:-translate-y-1 bg-white flex flex-col">
                    <div 
                      className="aspect-[4/3] bg-white relative flex items-center justify-center overflow-hidden border-b border-gray-100 cursor-zoom-in"
                      onClick={() => setPreviewImageUrl(p.image)}
                    >
                      <div className="w-full h-full flex items-center justify-center">
                        <img 
                          src={p.image}
                          alt={p.name} 
                          className="w-full h-full object-cover group-hover:scale-110 transition-all duration-700"
                          referrerPolicy="no-referrer"
                          loading="eager"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            if (!target.src.includes('picsum.photos')) {
                              target.src = `https://picsum.photos/seed/${p.id}/800/600`;
                            }
                          }}
                        />
                      </div>
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors flex items-center justify-center">
                      </div>
                    </div>
                    <div className="p-4 text-center flex-1 flex flex-col justify-between bg-white">
                      <h4 className="font-black text-gray-800 text-lg mb-3 px-2 min-h-[2.5rem] flex items-center justify-center line-clamp-2 leading-tight tracking-tight">{p.name}</h4>
                      <button 
                        onClick={() => {
                          setInput(prev => ({ ...prev, product: p }));
                          setShowLegend(false);
                        }}
                        className="w-full py-3.5 bg-red-600 text-white rounded-xl font-black text-base hover:bg-red-700 shadow-xl shadow-red-100 transition-all active:scale-95"
                      >
                        选择此款报价方案
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-4 border-t border-gray-100 text-center text-xs text-gray-400 font-medium">
              点击“选择此款”可直接切换当前报价方案
            </div>
          </div>
        </div>
      )}

      {showExample && (
        <div className="fixed inset-0 backdrop-blur-md bg-white/20 flex items-center justify-center p-4 z-50" onClick={() => setShowExample(false)}>
          <div className="bg-white p-6 rounded-lg max-w-md w-full relative shadow-2xl border border-gray-100" onClick={e => e.stopPropagation()}>
            <button onClick={() => setShowExample(false)} className="absolute top-2 right-2 text-gray-500 hover:text-gray-700 text-2xl">&times;</button>
            <h3 className="text-xl font-bold mb-4">上传图片示例</h3>
            <div className="space-y-4 text-sm text-gray-600">
              <p>为了获得准确识别结果，请确保：</p>
              <ul className="list-disc list-inside space-y-2">
                <li>图片为纯白色背景，文字无遮挡</li>
                <li>文字需填充任意颜色且为等比例</li>
              </ul>
              <div className="mt-4">
                <img 
                  src="https://api.apifox.com/api/v1/projects/7991410/resources/639241/image-preview" 
                  alt="上传示例" 
                  className="w-full h-auto rounded border border-gray-200"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>
            <button onClick={() => setShowExample(false)} className="w-full mt-6 bg-blue-600 text-white py-2 rounded font-bold">知道了</button>
          </div>
        </div>
      )}
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-4">
        <div className="space-y-4 md:col-span-1">
          <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 shadow-inner space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-gray-600">上传设计截图</label>
                <button onClick={() => setShowExample(true)} className="text-blue-500 hover:text-blue-700 flex items-center text-xs font-medium" title="查看上传示例">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                  参考示例
                </button>
              </div>
              <label 
                className="relative flex items-center justify-center w-full p-2 border border-gray-300 bg-white rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const files = e.dataTransfer.files;
                  if (files && files.length > 0) {
                    handleFileUpload({ target: { files } } as any);
                  }
                }}
              >
                <input 
                  type="file" 
                  onChange={handleFileUpload} 
                  className="hidden" 
                />
                <span className={`text-sm font-medium ${image ? 'text-green-600' : 'text-red-500'}`}>
                  {image ? '√设计截图已上传' : '点击上传或者拖动上传'}
                </span>
              </label>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-gray-600">选择产品</label>
              </div>
              <select className="w-full p-2 border border-gray-300 rounded-lg bg-white text-sm focus:ring-2 focus:ring-red-500 outline-none" value={input.product.id} onChange={(e) => setInput({...input, product: products.find(p => p.id === e.target.value)!})}>
                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
          </div>
          
          <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 shadow-inner space-y-3">
            <h4 className="font-bold mb-2 text-gray-700 flex items-center">
              <span className="w-1.5 h-5 bg-blue-600 rounded-full mr-2"></span>
              默认配置
            </h4>
            <div className="space-y-1.5">
              {input.product.defaultConfig.map((item, idx) => (
                <div key={idx} className="flex items-center p-2 bg-white border border-gray-200 rounded-lg">
                  <div className="text-xs font-medium text-gray-800">{item}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="md:col-span-2 bg-gray-50 p-4 rounded-xl border border-gray-100 shadow-inner flex flex-col">
            <h4 className="font-bold mb-2 text-gray-700 flex items-center">
              <span className="w-1.5 h-5 bg-red-600 rounded-full mr-2"></span>
              增费项目配置
            </h4>
            <div className="grid grid-cols-2 gap-2 mb-4">
                {input.product.addons.map(addon => {
                  const isDisabled = ["钢架喷漆", "加钢架带安字", "电源"].includes(addon.name);
                  let subtext = `+${addon.price}元/${addon.unit}`;
                  if (addon.name === "电源") subtext = "+35元/台";
                  if (addon.name === "加钢架带安字") subtext = "材料费*3倍";

                  return (
                    <label key={addon.name} className={`flex items-center p-2 bg-white border border-gray-200 rounded-lg transition group ${isDisabled ? 'cursor-not-allowed' : 'cursor-pointer hover:border-red-300 hover:bg-red-50'}`}>
                        <input 
                          type="checkbox" 
                          disabled={isDisabled}
                          checked={isDisabled || input.selectedAddons.includes(addon.name)} 
                          className="w-3.5 h-3.5 text-red-600 rounded focus:ring-red-500 disabled:opacity-50" 
                          onChange={(e) => {
                            if (isDisabled) return;
                            const newAddons = e.target.checked ? [...input.selectedAddons, addon.name] : input.selectedAddons.filter(a => a !== addon.name);
                            setInput({...input, selectedAddons: newAddons});
                          }} 
                        /> 
                        <div className="ml-2.5 flex items-center justify-between flex-1">
                          <div className={`text-xs font-medium text-gray-800 ${!isDisabled && 'group-hover:text-red-700'}`}>{addon.name}</div>
                          <div className={`text-xs font-medium text-gray-800 ${!isDisabled && 'group-hover:text-red-700'}`}>{subtext}</div>
                        </div>
                    </label>
                  );
                })}
            </div>
            
            <div className="mt-auto pt-3 border-t border-gray-200/60">
                <h5 className="text-xs font-bold text-gray-800 mb-1">广告字算量规则：</h5>
                <div className="text-xs font-medium text-gray-800 space-y-0.5 leading-relaxed">
                    <p>当广告字的宽度、高度均＜100cm时，取宽、高中数值较大的一边计算价格（单位：cm）；</p>
                    <p>当广告字的宽度或高度其中一边≥100cm时，取宽、高中数值较大的一边计算价格（单位：cm）；</p>
                    <p>当广告字的宽度、高度均≥100cm时，按 “宽度 × 高度” 的实际面积计算价格（单位：㎡）；</p>
                    <p>当宽高比例 ≥ 10:1 时，计价数值按 1/2 计算；当宽高比例 ≥ 20:1 时，计价数值按 1/3 计算。</p>
                </div>
            </div>
        </div>
      </div>

      <div className="mt-4 flex flex-col md:flex-row items-center justify-between gap-2 bg-gray-100 p-2 rounded-2xl border border-gray-200 shadow-inner">
        {/* Step 1 */}
        <button 
          onClick={detectText} 
          className="flex-none flex items-center h-[72px] p-3 px-6 bg-white rounded-xl shadow-sm hover:bg-purple-50 transition-all border border-transparent hover:border-purple-200 group disabled:opacity-50 hover:scale-105" 
          disabled={isDetecting}
        >
          <div className="w-10 h-10 rounded-lg bg-purple-600 text-white flex items-center justify-center font-black text-lg shadow-lg transition-transform shrink-0">1</div>
          <div className="ml-3 text-left">
            <div className="text-[10px] font-bold text-purple-500 uppercase tracking-tighter">STP 01</div>
            <div className="text-sm font-black text-gray-800">{isDetecting ? '识别中...' : '自动识别文字'}</div>
          </div>
        </button>
        
        {/* Connector 1 */}
        <div className="hidden md:flex items-center justify-center mx-4 z-10">
          <div className="w-8 h-8 rounded-full bg-white border-2 border-blue-100 flex items-center justify-center shadow-md">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="text-blue-600"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </div>
        </div>

        {/* Step 2 */}
        <div className="flex-none flex items-center h-[72px] p-3 px-6 bg-white rounded-xl shadow-sm border border-transparent hover:scale-105 transition-transform">
          <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center font-black text-lg shadow-lg shrink-0">2</div>
          <div className="ml-3">
            <div className="text-[10px] font-bold text-blue-500 uppercase tracking-tighter">STP 02</div>
            <div className="flex items-center space-x-2">
              <span className="text-sm font-black text-gray-800 whitespace-nowrap">输入实际高度</span>
              <div className="relative max-w-[100px]">
                <input 
                    type="number" 
                    placeholder="例如: 50" 
                    className="w-full p-1.5 pr-8 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm font-bold bg-gray-50" 
                    value={actualHeight || ''}
                    onChange={(e) => setActualHeight(Number(e.target.value))} 
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400">cm</span>
              </div>
            </div>
          </div>
        </div>

        {/* Connector 2 */}
        <div className="hidden md:flex items-center justify-center mx-4 z-10">
          <div className="w-8 h-8 rounded-full bg-white border-2 border-blue-100 flex items-center justify-center shadow-md">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="text-blue-600"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </div>
        </div>

        {/* Step 3 */}
        <button 
          onClick={calculate} 
          className="flex-none flex items-center h-[72px] p-3 px-6 bg-white rounded-xl shadow-sm hover:bg-red-50 transition-all border border-transparent hover:border-red-200 group hover:scale-105"
        >
          <div className="w-10 h-10 rounded-lg bg-red-700 text-white flex items-center justify-center font-black text-lg shadow-lg transition-transform shrink-0">3</div>
          <div className="ml-3 text-left">
            <div className="text-[10px] font-bold text-red-500 uppercase tracking-tighter">STP 03</div>
            <div className="text-sm font-black text-gray-800">点击计算报价</div>
          </div>
        </button>

        {/* Connector 3 */}
        <div className="hidden md:flex items-center justify-center mx-4 z-10">
          <div className="w-8 h-8 rounded-full bg-white border-2 border-blue-100 flex items-center justify-center shadow-md">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="text-blue-600"><polyline points="9 18 15 12 9 6"></polyline></svg>
          </div>
        </div>

        {/* Step 4 */}
        <button 
          onClick={downloadResult} 
          className="flex-none flex items-center h-[72px] p-3 px-6 bg-white rounded-xl shadow-sm hover:bg-green-50 transition-all border border-transparent hover:border-green-200 group hover:scale-105"
          disabled={!result}
        >
          <div className="w-10 h-10 rounded-lg bg-green-600 text-white flex items-center justify-center font-black text-lg shadow-lg transition-transform shrink-0">4</div>
          <div className="ml-3 text-left">
            <div className="text-[10px] font-bold text-green-500 uppercase tracking-tighter">STP 04</div>
            <div className="text-sm font-black text-gray-800">下载保存图片</div>
          </div>
        </button>
      </div>
      {status && <div className="mt-2 text-base font-bold text-blue-600">{status}</div>}

      <div ref={exportRef} className="bg-white mt-6">
        {image && (
          <div className="mb-6 relative">
            <div 
              ref={containerRef} 
              className={`border-2 rounded-xl bg-gray-100 flex justify-center items-start shadow-inner group/canvas relative outline-none transition-colors ${isExporting ? 'border-transparent' : `overflow-hidden ${isCanvasSelected ? 'border-blue-500 ring-1 ring-blue-500' : 'border-gray-300'}`}`}
              style={{ height: isExporting ? 'auto' : `${Math.max(300, (containerSize.width / (imageSize.width / imageSize.height)) + 140)}px` }}
              tabIndex={0}
              onClick={(e) => {
                if (e.target === containerRef.current) {
                  setIsCanvasSelected(prev => !prev);
                  setSelectedId(null);
                }
              }}
            >
                {/* Manual Add Box Button */}
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    addRect();
                  }}
                  className="absolute top-4 left-4 z-30 w-10 h-10 bg-white/90 backdrop-blur shadow-lg rounded-xl border border-gray-200 flex items-center justify-center text-blue-600 hover:bg-blue-50 hover:scale-110 transition-all active:scale-95 group"
                  title="手动添加测量框"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                  <span className="absolute left-12 bg-gray-800 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">手动添加框</span>
                </button>

                <Stage 
                  width={isExporting ? imageSize.width : containerSize.width} 
                  height={isExporting ? imageSize.height : containerSize.height} 
                  scaleX={isExporting ? 1 : zoom}
                  scaleY={isExporting ? 1 : zoom}
                  x={isExporting ? 0 : stagePos.x}
                  y={isExporting ? 0 : stagePos.y}
                  onWheel={handleWheel}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={() => setIsPanning(false)}
                  className={isPanning ? 'cursor-grabbing' : 'cursor-default'}
                >
                    <Layer>
                        <KonvaImage image={imgElement} width={imageSize.width} height={imageSize.height} />
                        {!isExporting && rects.map(r => (
                            <DraggableRect 
                                key={r.id} 
                                shapeProps={r} 
                                isSelected={r.id === selectedId} 
                                onSelect={() => setSelectedId(r.id)} 
                                onChange={(newAttrs: any) => setRects(rects.map(rect => rect.id === newAttrs.id ? newAttrs : rect))} 
                                onDelete={() => {
                                    setRects(prev => prev.filter(rect => rect.id !== r.id));
                                    if (selectedId === r.id) setSelectedId(null);
                                }}
                            />
                        ))}
                    </Layer>
                </Stage>
            </div>
            
            {!isExporting && (
              <div className="mt-3 flex flex-col sm:flex-row items-center justify-between gap-4 bg-gray-50 p-3 rounded-lg border border-gray-200">
                {/* Zoom Controls */}
                <div className="flex items-center space-x-2">
                  <button onClick={() => handleZoomSlider(Math.max(0.1, zoom - 0.1))} className="p-1.5 hover:bg-white rounded-md text-gray-600 shadow-sm border border-transparent hover:border-gray-200 transition-all" title="缩小">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
                  </button>
                  <input 
                    type="range" 
                    min="0.1" 
                    max="3" 
                    step="0.1" 
                    value={zoom} 
                    onChange={(e) => handleZoomSlider(parseFloat(e.target.value))}
                    className="w-24 h-1.5 bg-gray-300 rounded-lg appearance-none cursor-pointer accent-red-600"
                  />
                  <button onClick={() => handleZoomSlider(Math.min(3, zoom + 0.1))} className="p-1.5 hover:bg-white rounded-md text-gray-600 shadow-sm border border-transparent hover:border-gray-200 transition-all" title="放大">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
                  </button>
                  <span className="text-xs font-bold text-gray-600 w-10 text-center">{Math.round(zoom * 100)}%</span>
                  <div className="w-px h-4 bg-gray-300 mx-1"></div>
                  <button onClick={centerImage} className="text-xs font-medium text-blue-600 hover:text-blue-800 px-2 py-1 hover:bg-blue-50 rounded transition-colors">复位</button>
                </div>

                {/* Hint Text */}
                <div className="text-sm text-gray-500 font-medium flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1.5 text-blue-500"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                  若识别框与文字未完全对齐可重新点击「自动识别文字」按钮或者手动调整
                </div>
              </div>
            )}
          </div>
        )}
        
        {result && (
          <div className="mt-6 space-y-4 p-4">
            <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse text-gray-700">
              <thead className="bg-gray-100">
                <tr>
                  <th className="p-2 border font-medium">名称</th>
                  <th className="p-2 border font-medium">类型</th>
                  <th className="p-2 border font-medium">实际尺寸(cm)</th>
                  <th className="p-2 border font-medium">计价方式</th>
                  <th className="p-2 border font-medium">计价数值</th>
                  <th className="p-2 border font-medium">单价</th>
                  <th className="p-2 border font-medium">增费项目</th>
                  <th className="p-2 border font-medium">金额</th>
                </tr>
              </thead>
              <tbody>
                  {result.items.map((item, i) => (
                      <tr key={i} className="border-b hover:bg-gray-50">
                          <td className="p-2 border font-medium">{item.name}</td>
                          <td className="p-2 border font-medium">
                            <select
                              className="w-full p-1 border border-gray-300 rounded bg-white text-sm outline-none focus:ring-1 focus:ring-blue-500"
                              value={item.type}
                              onChange={(e) => {
                                const newType = e.target.value;
                                const newRects = rects.map((r, idx) => {
                                  if (idx === i) {
                                    let newAddons = [...r.selectedAddons];
                                    if (newType === 'logo') {
                                      if (!newAddons.includes('实心复杂LOGO') && input.product.addons.some(a => a.name === '实心复杂LOGO')) {
                                        newAddons.push('实心复杂LOGO');
                                      }
                                    } else if (r.type === 'logo' && newType !== 'logo') {
                                      newAddons = newAddons.filter(a => a !== '实心复杂LOGO');
                                    }
                                    return { ...r, type: newType, selectedAddons: newAddons };
                                  }
                                  return r;
                                });
                                setRects(newRects);
                              }}
                            >
                              <option value="chinese">中文</option>
                              <option value="english">英文</option>
                              <option value="logo">标志LOGO</option>
                              <option value="other">其他</option>
                            </select>
                          </td>
                          <td className="p-2 border font-medium">{item.width} x {item.height}</td>
                          <td className="p-2 border font-medium">{item.pricingArea > 0 ? '面积' : '长度'}</td>
                          <td className="p-2 border font-medium">{item.formula}</td>
                          <td className="p-2 border font-medium">
                            {item.isOutOfRange ? '-' : `¥${item.unitPrice}`}
                          </td>
                          <td className="p-2 border font-medium">
                            <div className="flex flex-wrap gap-1 max-w-[200px]">
                              {!item.isOutOfRange && item.selectedAddons.map(addonName => {
                                const addon = input.product.addons.find(a => a.name === addonName);
                                let displayPrice = addon?.price;
                                let displayUnit: string | undefined = addon?.unit;
                                
                                if (addon && item.pricingArea > 0 && addon.unit === 'cm') {
                                  displayPrice = addon.price * 100;
                                  displayUnit = 'm²';
                                }

                                return (
                                  <span key={addonName} className="bg-red-100 text-red-700 px-1.5 py-0.5 rounded text-sm flex items-center font-medium">
                                    {addonName}{addon ? `(+${displayPrice}元/${displayUnit})` : ''}
                                    <button 
                                      onClick={() => {
                                        const newRects = rects.map((r, idx) => {
                                          if (idx === i) {
                                            return { ...r, selectedAddons: r.selectedAddons.filter((a: string) => a !== addonName) };
                                          }
                                          return r;
                                        });
                                        setRects(newRects);
                                      }}
                                      className="ml-1 hover:text-red-900"
                                    >
                                      ×
                                    </button>
                                  </span>
                                );
                              })}
                              <select 
                                className="text-sm border border-gray-300 rounded px-1 h-7 font-medium"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (!val) return;
                                  const newRects = rects.map((r, idx) => {
                                    if (idx === i) {
                                      const current = r.selectedAddons || [];
                                      if (!current.includes(val)) {
                                        return { ...r, selectedAddons: [...current, val] };
                                      }
                                    }
                                    return r;
                                  });
                                  setRects(newRects);
                                  e.target.value = "";
                                }}
                              >
                                <option value="">+ 增费</option>
                                {input.product.addons
                                  .filter(a => !["钢架喷漆", "加钢架带安字", "电源"].includes(a.name))
                                  .map(a => <option key={a.name} value={a.name}>{a.name}</option>)
                                }
                              </select>
                            </div>
                          </td>
                          <td className="p-2 border font-medium">
                            {item.isOutOfRange ? (
                              <span className="text-red-500 text-xs">包含超出尺寸项目，建议人工核价</span>
                            ) : (
                              `¥${Math.round(item.itemBasePrice + item.itemAddonPrice)}`
                            )}
                          </td>
                      </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-gray-50 p-5 rounded-xl border border-gray-200">
              <h4 className="font-bold mb-3 text-gray-700">报价计算详情</h4>
              <ul className="space-y-2 text-sm text-gray-600">
                {result.calculationProcess.map((step, i) => (
                  <li key={i} className="flex items-start">
                    <span className="w-5 h-5 bg-red-100 text-red-600 rounded-full flex items-center justify-center text-xs mr-2 mt-0.5 flex-shrink-0">{i+1}</span>
                    {step}
                  </li>
                ))}
              </ul>
            </div>
            
            <div className="bg-red-50 p-6 rounded-xl border border-red-100 flex flex-col justify-center items-end">
              <div className="text-gray-600 mb-1">预估总价</div>
              <div className="text-4xl font-black text-red-700">¥{result.totalPrice}</div>
              {result.items.some(i => i.isOutOfRange) && (
                <div className="mt-2 text-xs text-red-600 font-bold text-right">
                  * 包含超出尺寸项目，建议人工核价
                </div>
              )}
              {result.powerSupplyCount !== undefined && (
                <div className="mt-4 text-sm text-red-600 font-medium bg-white px-3 py-1 rounded-full border border-red-200">
                  建议配备: {result.powerSupplyCount} 台电源
                </div>
              )}
            </div>
          </div>
          
          {/* Manufacturer Contact Info in Export */}
          {(currentManufacturer?.address || currentManufacturer?.phone || (currentManufacturer?.qrcodes && currentManufacturer.qrcodes.length > 0)) && (
            <div className="mt-6 pt-4 border-t border-gray-200 flex flex-col sm:flex-row justify-between items-start sm:items-center text-sm text-gray-500">
              <div className="flex items-center gap-2 mb-2 sm:mb-0">
                {currentManufacturer.logo && <img src={currentManufacturer.logo} alt="logo" className="h-6 object-contain" />}
                <span className="font-bold text-gray-700">{currentManufacturer.name}</span>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex flex-col sm:items-end text-xs">
                  {currentManufacturer.address && <div>地址：{currentManufacturer.address}</div>}
                  {currentManufacturer.phone && <div>电话：{currentManufacturer.phone}</div>}
                </div>
                <div className="flex gap-2">
                  {(currentManufacturer.qrcodes || []).map((qr, idx) => (
                    <div key={idx} className="flex flex-col items-center">
                      <img src={qr.url} alt={qr.label} className="w-12 h-12 border rounded p-0.5 bg-white" />
                      <span className="text-[10px] mt-0.5 scale-75 origin-top font-normal">{qr.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  </div>
)}

    {/* AI Effect Diagram Section */}
        {activeTab === 'ai' && (
          <div className="p-5 bg-gradient-to-br from-gray-50 to-blue-50 rounded-3xl border border-blue-100 shadow-xl animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-black text-gray-700 flex items-center">
                  <span className="w-1.5 h-1.5 bg-blue-600 rounded-full mr-2"></span>
                  描述您的创意
                </label>
                <div className="relative">
                  <textarea 
                    value={imagePrompt}
                    onChange={(e) => {
                      const value = e.target.value;
                      const selectionStart = e.target.selectionStart;
                      setImagePrompt(value);
                      setMentionCursorPos(selectionStart);

                      const lastAt = value.lastIndexOf('@', selectionStart - 1);
                      if (lastAt !== -1) {
                        const textAfterAt = value.substring(lastAt + 1, selectionStart);
                        if (!textAfterAt.includes(' ') && !textAfterAt.includes('\n')) {
                          setMentionQuery(textAfterAt);
                          setMentionSelectedIndex(0);
                          setShowMentions(true);
                          return;
                        }
                      }
                      setShowMentions(false);
                    }}
                    onKeyDown={(e) => {
                      if (showMentions) {
                        const filteredProducts = products.filter(p => p.name.toLowerCase().includes(mentionQuery.toLowerCase()));
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setMentionSelectedIndex(prev => (prev + 1) % filteredProducts.length);
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setMentionSelectedIndex(prev => (prev - 1 + filteredProducts.length) % filteredProducts.length);
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          if (filteredProducts[mentionSelectedIndex]) {
                            const p = filteredProducts[mentionSelectedIndex];
                            const lastAt = imagePrompt.lastIndexOf('@', mentionCursorPos - 1);
                            if (lastAt !== -1) {
                              const before = imagePrompt.substring(0, lastAt);
                              const after = imagePrompt.substring(mentionCursorPos);
                              setImagePrompt(`${before}@${p.name} ${after}`);
                            }
                            setShowMentions(false);
                            
                            fetch(p.image).then(response => response.blob()).then(blob => {
                              return new Promise<{base64: string, type: string}>((resolve) => {
                                const reader = new FileReader();
                                reader.onloadend = () => resolve({base64: reader.result as string, type: blob.type});
                                reader.readAsDataURL(blob);
                              });
                            }).then(({base64, type}) => {
                              setReferenceImages(prev => {
                                if (prev.length < 8 && !prev.some(img => img.url === base64)) {
                                  return [...prev, { url: base64, mimeType: type, productName: p.name }];
                                }
                                return prev;
                              });
                            });
                          }
                        } else if (e.key === 'Escape') {
                          setShowMentions(false);
                        }
                      }
                    }}
                    placeholder="例如：将图1“如家”两个字做成@无边字的效果，并精准合成到图2形象墙合适位置，自然融合，整体画面真实、无违和感...(支持输入 @产品名称 引用产品图)"
                    className="w-full h-40 p-4 bg-white border border-gray-200 rounded-2xl shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none text-sm leading-relaxed"
                  />
                  
                  {/* Mention Autocomplete Dropdown */}
                  {showMentions && (
                    <div 
                      ref={mentionRef}
                      className="absolute bottom-full left-0 mb-2 w-64 bg-white rounded-xl shadow-2xl border border-gray-100 overflow-hidden z-50 animate-in fade-in slide-in-from-bottom-2"
                    >
                      <div className="max-h-48 overflow-y-auto">
                        {products
                          .filter(p => p.name.toLowerCase().includes(mentionQuery.toLowerCase()))
                          .map((p, index) => (
                            <button
                              key={p.id}
                              onClick={async () => {
                                const lastAt = imagePrompt.lastIndexOf('@', mentionCursorPos - 1);
                                if (lastAt !== -1) {
                                  const before = imagePrompt.substring(0, lastAt);
                                  const after = imagePrompt.substring(mentionCursorPos);
                                  setImagePrompt(`${before}@${p.name} ${after}`);
                                }
                                setShowMentions(false);
                                
                                // Add to reference images if not already there
                                try {
                                  const response = await fetch(p.image);
                                  const blob = await response.blob();
                                  const base64 = await new Promise<string>((resolve) => {
                                    const reader = new FileReader();
                                    reader.onloadend = () => resolve(reader.result as string);
                                    reader.readAsDataURL(blob);
                                  });
                                  if (referenceImages.length < 8 && !referenceImages.some(img => img.url === base64)) {
                                    setReferenceImages(prev => [...prev, { url: base64, mimeType: 'image/png', productName: p.name }]);
                                  }
                                } catch (e) {
                                  console.error('Failed to add reference image:', e);
                                }
                              }}
                              className={`w-full px-4 py-2 text-left text-sm transition-colors ${index === mentionSelectedIndex ? 'bg-blue-50 text-blue-600' : 'hover:bg-blue-50 hover:text-blue-600'}`}
                            >
                              <span className="font-medium">{p.name}</span>
                            </button>
                          ))
                        }
                        {products.filter(p => p.name.toLowerCase().includes(mentionQuery.toLowerCase())).length === 0 && (
                          <div className="p-4 text-center text-xs text-gray-400">未找到匹配产品</div>
                        )}
                      </div>
                    </div>
                  )}
                  
                  {/* Reference Image Upload for Image-to-Image */}
                  <div className="absolute bottom-4 left-4 flex flex-wrap gap-3 max-w-[75%]">
                    {referenceImages.map((img, idx) => (
                      <div 
                        key={idx} 
                        className="relative group/img w-14 h-14 rounded-xl overflow-hidden border-2 border-white shadow-md bg-white cursor-pointer hover:ring-2 hover:ring-blue-400 transition-all"
                        onClick={() => setPreviewImageUrl(img.url)}
                      >
                        <img src={img.url} className="w-full h-full object-cover" />
                        
                        {/* Delete Button - Red X in top right */}
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setReferenceImages(prev => prev.filter((_, i) => i !== idx));
                          }}
                          className="absolute top-0 right-0 w-5 h-5 bg-red-500 text-white flex items-center justify-center rounded-bl-lg opacity-0 group-hover/img:opacity-100 transition-opacity z-10"
                          title="移除"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                        </button>

                        <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-[10px] text-white text-center py-0.5 font-bold">图{idx+1}</div>
                      </div>
                    ))}
                    
                    {referenceImages.length < 8 && (
                      <label className="cursor-pointer w-14 h-14 flex items-center justify-center bg-gray-50 hover:bg-gray-100 text-gray-400 rounded-xl transition-colors border-2 border-gray-200 border-dashed" title="上传参考图 (最多8张)">
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                        <input 
                          type="file" 
                          accept="image/*" 
                          multiple
                          className="hidden" 
                          onChange={(e) => {
                            const files = Array.from(e.target.files || []);
                            const remaining = 8 - referenceImages.length;
                            const toUpload = files.slice(0, remaining);
                            
                            toUpload.forEach(file => {
                              const reader = new FileReader();
                              reader.onload = () => {
                                setReferenceImages(prev => [...prev, { url: reader.result as string, mimeType: file.type }]);
                              };
                              reader.readAsDataURL(file);
                            });
                          }}
                        />
                      </label>
                    )}
                  </div>

                  <button 
                    onClick={optimizePrompt}
                    disabled={isOptimizingPrompt || !imagePrompt.trim()}
                    className="absolute bottom-4 right-4 px-4 py-2 bg-blue-50 text-blue-700 rounded-xl font-bold text-xs hover:bg-blue-100 transition-colors flex items-center space-x-1 disabled:opacity-50"
                  >
                    {isOptimizingPrompt ? (
                      <svg className="animate-spin h-3 w-3 mr-1" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path><path d="M5 3v4"></path><path d="M19 17v4"></path><path d="M3 5h4"></path><path d="M17 19h4"></path></svg>
                    )}
                    <span>AI 优化提示词</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-black text-gray-500 uppercase tracking-widest">选择模型</label>
                  <select 
                    value={selectedImageModel}
                    onChange={(e) => setSelectedImageModel(e.target.value as any)}
                    className="w-full p-3 bg-white border border-gray-200 rounded-xl text-sm shadow-sm"
                  >
                    <option value="gemini-3.1-flash-image-preview">NanoBanana 2</option>
                    <option value="gemini-3-pro-image-preview">NanoBanana Pro</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black text-gray-500 uppercase tracking-widest">生成质量</label>
                  <select 
                    value={imageQuality}
                    onChange={(e) => setImageQuality(e.target.value as any)}
                    className="w-full p-3 bg-white border border-gray-200 rounded-xl text-sm shadow-sm"
                  >
                    <option value="1K">1K 标准</option>
                    <option value="2K">2K 高清</option>
                    <option value="4K">4K 超清</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black text-gray-500 uppercase tracking-widest">画面比例</label>
                  <select 
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value)}
                    className="w-full p-3 bg-white border border-gray-200 rounded-xl text-sm shadow-sm"
                  >
                    {allAspectRatios.map(ratio => (
                      <option key={ratio.value} value={ratio.value}>{ratio.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <button 
                onClick={generateImage}
                disabled={isGeneratingImage || !imagePrompt.trim()}
                className="w-full py-4 bg-blue-600 text-white rounded-2xl font-black text-lg shadow-xl shadow-blue-200 hover:bg-blue-700 transition-all disabled:opacity-50 flex items-center justify-center space-x-3"
              >
                {isGeneratingImage ? (
                  <>
                    <svg className="animate-spin h-5 w-5 text-white" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                    <span>正在绘制效果图...</span>
                  </>
                ) : (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                    <span>立即生成效果图</span>
                  </>
                )}
              </button>
              <p className="text-xs text-black text-center mt-3 leading-relaxed opacity-70">
                温馨提示：<br />
                使用前请先确保已在“厂家配置”中设置 API 密钥。<br />
                密钥可凭订单号向厂家免费领取，也可在线充值购买。
              </p>
            </div>

            <div className="relative aspect-square bg-gray-100 rounded-3xl flex items-center justify-center overflow-hidden group">
              {generatedImageUrl ? (
                <>
                  {/* Gaussian Blur Background */}
                  <div 
                    className="absolute inset-0 z-0 opacity-80 blur-3xl scale-125"
                    style={{
                      backgroundImage: `url(${generatedImageUrl})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center'
                    }}
                  />
                  <img 
                    src={generatedImageUrl} 
                    alt="AI Generated" 
                    className="relative z-10 w-full h-full object-contain cursor-pointer"
                    onClick={() => setPreviewImageUrl(generatedImageUrl)}
                  />
                  <div className="absolute top-4 right-4 flex items-center space-x-2 opacity-0 group-hover:opacity-100 transition-opacity z-20">
                    <button 
                      onClick={() => setPreviewImageUrl(generatedImageUrl)}
                      className="p-2.5 bg-white/90 backdrop-blur-sm rounded-xl text-blue-600 shadow-lg hover:bg-white hover:scale-105 transition-all border border-gray-100"
                      title="放大查看"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
                    </button>
                    <button 
                      onClick={() => {
                        if (referenceImages.length < 8) {
                          setReferenceImages(prev => [...prev, { url: generatedImageUrl!, mimeType: 'image/png' }]);
                          alert('已将生成的图片添加为参考图（图' + (referenceImages.length + 1) + '）');
                        } else {
                          alert('参考图已达上限（8张）');
                        }
                      }}
                      className="p-2.5 bg-white/90 backdrop-blur-sm rounded-xl text-green-600 shadow-lg hover:bg-white hover:scale-105 transition-all border border-gray-100"
                      title="作为参考图编辑"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                    </button>
                    <a 
                      href={generatedImageUrl} 
                      download="效果图.png"
                      className="p-2.5 bg-white/90 backdrop-blur-sm rounded-xl text-gray-700 shadow-lg hover:bg-white hover:scale-105 transition-all border border-gray-100"
                      title="下载"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                    </a>
                    <button 
                      onClick={() => setGeneratedImageUrl(null)}
                      className="p-2.5 bg-white/90 backdrop-blur-sm rounded-xl text-red-600 shadow-lg hover:bg-white hover:scale-105 transition-all border border-gray-100"
                      title="删除"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-center space-y-4 p-10">
                  <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto">
                    <svg className="text-gray-300" xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                  </div>
                  <p className="text-gray-400 font-bold">生成的效果图将显示在这里</p>
                  <p className="text-xs text-gray-300">支持 1K/2K/4K 分辨率，多种比例可选</p>
                </div>
              )}
            </div>

            {/* AI Effect Result Footer */}
            {generatedImageUrl && (currentManufacturer?.address || currentManufacturer?.phone || (currentManufacturer?.qrcodes && currentManufacturer.qrcodes.length > 0)) && (
              <div className="mt-4 p-4 bg-white rounded-2xl border border-blue-100 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center text-xs text-gray-500">
                <div className="flex items-center gap-2 mb-2 sm:mb-0">
                  {currentManufacturer.logo && <img src={currentManufacturer.logo} alt="logo" className="h-5 object-contain" />}
                  <span className="font-bold text-gray-700">{currentManufacturer.name}</span>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex flex-col sm:items-end">
                    {currentManufacturer.address && <div>地址：{currentManufacturer.address}</div>}
                    {currentManufacturer.phone && <div>电话：{currentManufacturer.phone}</div>}
                  </div>
                  <div className="flex gap-2">
                    {(currentManufacturer.qrcodes || []).map((qr, idx) => (
                      <div key={idx} className="flex flex-col items-center">
                        <img src={qr.url} alt={qr.label} className="w-10 h-10 border rounded p-0.5 bg-white" />
                        <span className="text-[9px] mt-0.5 scale-75 origin-top font-normal">{qr.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      {/* Company Information Footer */}
      <div className="mt-6 pt-6 border-t border-gray-200 grid grid-cols-1 md:grid-cols-3 gap-8 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="md:col-span-2 space-y-4">
          <div className="flex items-center space-x-3">
            {currentManufacturer?.logo ? (
              <img src={currentManufacturer.logo} alt="logo" className="h-12 object-contain" />
            ) : (
              <div className="w-12 h-12 bg-red-700 rounded-xl flex items-center justify-center text-white font-bold text-xl shadow-lg">
                {currentManufacturer?.name?.substring(0, 2) || '诚意'}
              </div>
            )}
            <div>
              <h3 className="text-xl font-bold text-gray-900">{currentManufacturer?.name || '重庆诚意广告有限公司'}</h3>
              <p className="text-sm text-gray-500 uppercase tracking-wider opacity-60">Precision Signage Factory</p>
            </div>
          </div>
          
          <div className="flex flex-col space-y-3 text-sm text-gray-600">
            {currentManufacturer?.address && (
              <div className="flex items-start space-x-2">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-600 mt-0.5 shrink-0"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                <span>地址：{currentManufacturer.address}</span>
              </div>
            )}
            {currentManufacturer?.phone && (
              <div className="flex items-start space-x-2">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-red-600 mt-0.5 shrink-0"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                <span>电话：{currentManufacturer.phone}</span>
              </div>
            )}
          </div>
        </div>
        
        <div className="flex flex-wrap justify-center md:justify-end gap-6">
          {(currentManufacturer?.qrcodes || []).map((qr, idx) => (
            <div key={idx} className="flex flex-col items-center">
              <div className="bg-white p-2 border border-gray-200 rounded-xl shadow-sm">
                <img 
                  src={qr.url} 
                  alt={qr.label} 
                  className="w-24 h-24 rounded-lg object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <p className="mt-2 text-[12px] font-normal text-gray-400 uppercase tracking-widest text-center">{qr.label}</p>
            </div>
          ))}
          {(!currentManufacturer?.qrcodes || currentManufacturer.qrcodes.length === 0) && (
            <div className="flex flex-col items-center">
              <div className="bg-white p-2 border border-gray-200 rounded-xl shadow-sm">
                <img 
                  src="https://api.apifox.com/api/v1/projects/7991410/resources/639245/image-preview" 
                  alt="微信客服" 
                  className="w-24 h-24 rounded-lg"
                  referrerPolicy="no-referrer"
                />
              </div>
              <p className="mt-2 text-[12px] font-normal text-gray-400 uppercase tracking-widest text-center">联系微信客服</p>
            </div>
          )}
        </div>
      </div>

      {/* Image Preview Modal */}
      {previewImageUrl && (
        <div 
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 sm:p-20 bg-black/95 backdrop-blur-md animate-in fade-in duration-200 cursor-pointer"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div className="relative w-full h-full flex items-center justify-center" onClick={e => e.stopPropagation()}>
            <img 
              src={previewImageUrl} 
              className="max-w-full max-h-full object-contain shadow-2xl rounded-xl border-4 border-white/10" 
              alt="Preview"
              onClick={() => setPreviewImageUrl(null)}
            />
            <button 
              onClick={() => setPreviewImageUrl(null)}
              className="absolute -top-12 -right-12 p-5 bg-red-600 hover:bg-red-700 text-white rounded-full transition-all shadow-2xl hover:scale-110 z-[110]"
              title="关闭"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
        </div>
      )}
      {/* Preload Product Images and Example Image */}
      <div className="hidden" aria-hidden="true">
        {products.map(p => (
          <img key={p.id} src={p.image} alt="" referrerPolicy="no-referrer" />
        ))}
        <img src="https://api.apifox.com/api/v1/projects/7991410/resources/639241/image-preview" alt="" referrerPolicy="no-referrer" />
      </div>
    </div>
  );
}
