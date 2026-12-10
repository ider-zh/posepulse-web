// 获取视频元素和画布元素
const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const notification = document.getElementById('notification');

// 定义通知时间间隔（单位：毫秒）
const NOTIFICATION_INTERVAL = 10000;
let lastNotificationTime = 0;

// 初始化 MediaPipe 的手部和面部检测
const hands = new Hands({
    locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands`;
    }
});
hands.setOptions({
    maxNumHands: 1,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});
hands.onResults(onResults);

const faceMesh = new FaceMesh({
    locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh`;
    }
});
faceMesh.setOptions({
    maxNumFaces: 1,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});
faceMesh.onResults(onResults);

// 启动摄像头
async function startCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        video.srcObject = stream;
        video.addEventListener('loadeddata', () => {
            hands.send({ image: video });
            faceMesh.send({ image: video });
        });
    } catch (error) {
        console.error('无法访问摄像头:', error);
    }
}

// 处理检测结果
function onResults(results) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    if (results.multiHandLandmarks && results.multiFaceLandmarks) {
        const handLandmarks = results.multiHandLandmarks[0];
        const faceLandmarks = results.multiFaceLandmarks[0];

        // 定义面部区域关键点索引
        const foreheadTop = 10;
        const foreheadLeft = 103;
        const foreheadRight = 332;
        const faceLeft = 127;
        const faceRight = 356;
        const faceTop = 10;
        const faceBottom = 152;

        // 获取手部关键点
        const handX = handLandmarks.landmark[8].x;
        const handY = handLandmarks.landmark[8].y;

        // 获取面部关键点
        const foreheadTopY = faceLandmarks.landmark[foreheadTop].y;
        const foreheadLeftX = faceLandmarks.landmark[foreheadLeft].x;
        const foreheadRightX = faceLandmarks.landmark[foreheadRight].x;
        const faceLeftX = faceLandmarks.landmark[faceLeft].x;
        const faceRightX = faceLandmarks.landmark[faceRight].x;
        const faceTopY = faceLandmarks.landmark[faceTop].y;
        const faceBottomY = faceLandmarks.landmark[faceBottom].y;

        // 判断手是否在额头上
        if (handX > foreheadLeftX && handX < foreheadRightX && handY < foreheadTopY) {
            showNotification('检测到手在额头上！');
        }

        // 判断手是否在脸上
        if (handX > faceLeftX && handX < faceRightX && handY > faceTopY && handY < faceBottomY) {
            showNotification('检测到手在脸上！');
        }

        // 判断手是否接近鼻子
        const noseX = faceLandmarks.landmark[4].x;
        const noseY = faceLandmarks.landmark[4].y;
        const distance = Math.sqrt((handX - noseX) ** 2 + (handY - noseY) ** 2);
        if (distance < 0.05) {
            showNotification('检测到挠鼻子动作！');
        }

        // 绘制手部关键点
        drawConnectors(ctx, handLandmarks, HAND_CONNECTIONS, { color: '#00FF00', lineWidth: 2 });
        drawLandmarks(ctx, handLandmarks, { color: '#FF0000', lineWidth: 2 });

        // 绘制面部关键点
        drawConnectors(ctx, faceLandmarks, FACEMESH_TESSELATION, { color: '#0000FF', lineWidth: 1 });
    }

    // 继续发送下一帧图像进行检测
    requestAnimationFrame(() => {
        hands.send({ image: video });
        faceMesh.send({ image: video });
    });
}

// 显示通知
function showNotification(message) {
    const currentTime = Date.now();
    if (currentTime - lastNotificationTime > NOTIFICATION_INTERVAL) {
        notification.textContent = message;
        lastNotificationTime = currentTime;
        setTimeout(() => {
            notification.textContent = '';
        }, 3000);
    }
}

// 启动摄像头
startCamera();