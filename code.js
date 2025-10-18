// 플러그인 초기화
figma.showUI(__html__, { width: 300, height: 278 });

// 선택 상태 추적 변수
let hasSelection = false;

// 현재 선택된 눈꺼진 레이어 ID 목록
let currentInvisibleLayerIds = [];

// 선택 변경 이벤트 리스너
figma.on('selectionchange', () => {
  const selection = figma.currentPage.selection;
  
  // 선택이 완전히 비어있는 경우
  if (selection.length === 0) {
    // 기본 상태로 돌아가기
    figma.ui.postMessage({ type: 'no-selection' });
    hasSelection = false;
    currentInvisibleLayerIds = [];
    return;
  }
  
  // 프레임이나 섹션이 있는지 확인
  const containers = selection.filter(item => item.type === 'FRAME' || item.type === 'SECTION');
  
  // 눈꺼진 레이어가 있는지 확인
  const invisibleLayers = selection.filter(item => item.visible === false);
  
  // 선택에 눈꺼진 레이어가 포함된 경우
  if (invisibleLayers.length > 0) {
    // 눈꺼진 레이어 ID 저장 및 UI에 알림
    currentInvisibleLayerIds = invisibleLayers.map(layer => layer.id);
    figma.ui.postMessage({ 
      type: 'selection', 
      count: invisibleLayers.length,
      ids: currentInvisibleLayerIds
    });
    return;
  }
  
  // 프레임이나 섹션이 선택된 경우 자동 스캔
  if (containers.length > 0) {
    hasSelection = true;
    // 자동 스캔 시작
    findInvisibleLayers();
  }
});

// 선택된 프레임 또는 섹션 내 invisible 레이어 찾기 및 선택하기
function findInvisibleLayers() {
  const selection = figma.currentPage.selection;
  
  // 선택된 항목이 없으면 알림
  if (selection.length === 0) {
    figma.ui.postMessage({ type: 'error', message: '프레임이나 섹션을 선택해주세요.' });
    return;
  }
  
  // 선택된 항목 중 프레임 또는 섹션만 처리
  const containers = selection.filter(item => item.type === 'FRAME' || item.type === 'SECTION');
  
  if (containers.length === 0) {
    figma.ui.postMessage({ type: 'error', message: '프레임이나 섹션을 선택해주세요.' });
    return;
  }
  
  // 스캔 시작 알림
  figma.ui.postMessage({ type: 'scanning' });
  
  // 모든 invisible 레이어 찾기
  const invisibleLayers = [];
  
  // 레이어 탐색 함수 (컴포넌트 내부는 무시)
  function traverseNode(node, isInsideComponent = false) {
    // 컴포넌트 내부인지 확인
    const checkInsideComponent = isInsideComponent || 
      node.type === 'COMPONENT' || 
      node.type === 'INSTANCE';
    
    // 현재 노드가 컴포넌트 내부가 아니고 invisible이면 추가
    if (!isInsideComponent && node.visible === false) {
      invisibleLayers.push(node);
    }
    
    // 자식 노드가 있으면 재귀적으로 탐색
    if ('children' in node) {
      for (const child of node.children) {
        traverseNode(child, checkInsideComponent);
      }
    }
  }
  
  // 선택된 모든 프레임 또는 섹션에 대해 invisible 레이어 찾기
  for (const container of containers) {
    traverseNode(container);
  }
  
  // 찾은 invisible 레이어가 있으면 선택
  if (invisibleLayers.length > 0) {
    figma.currentPage.selection = invisibleLayers;
    
    // 선택된 눈꺼진 레이어 ID 목록 업데이트
    currentInvisibleLayerIds = invisibleLayers.map(layer => layer.id);
  }
  
  // UI에 결과 전송
  figma.ui.postMessage({ 
    type: 'selection', 
    count: invisibleLayers.length,
    ids: invisibleLayers.map(layer => layer.id)
  });
}

// 선택된 invisible 레이어 삭제하기
async function deleteInvisibleLayers(layerIds) {
  let deletedCount = 0;
  
  // 각 ID에 해당하는 노드 찾아서 삭제
  for (const id of layerIds) {
    const node = await figma.getNodeByIdAsync(id);
    if (node) {
      node.remove();
      deletedCount++;
    }
  }
  
  // 피그마 기본 알림 표시
  if (deletedCount > 0) {
    figma.notify(`${deletedCount}개의 레이어를 삭제했습니다.`, { timeout: 3000 });
  }
  
  // 삭제 후 상태 리셋
  hasSelection = false;
  currentInvisibleLayerIds = [];
  
  // 삭제 결과 UI에 전송
  figma.ui.postMessage({ 
    type: 'deleted', 
    count: deletedCount 
  });
}

// UI에서 오는 메시지 처리
figma.ui.onmessage = async (msg) => {
  if (msg.type === 'find-invisible') {
    findInvisibleLayers();
  } else if (msg.type === 'delete-layers') {
    await deleteInvisibleLayers(msg.layerIds);
  } else if (msg.type === 'close') {
    figma.closePlugin();
  }
}; 