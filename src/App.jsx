import React, { useEffect, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot,
  doc,
  setDoc,
  getDoc,
  onSnapshot as onDocSnapshot
} from 'firebase/firestore';
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL
} from 'firebase/storage';

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyD62IkJBKaJtbmaXjc9nMTxOe-h8npwbpQ",
  authDomain: "karima0-8984d.firebaseapp.com",
  projectId: "karima0-8984d",
  storageBucket: "karima0-8984d.firebasestorage.app",
  messagingSenderId: "1093975750389",
  appId: "1:1093975750389:web:86717cf60baed71a81f7bc",
};

const DEFAULT_VIDEO_ID = 'M7lc1UVf-VE';

const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);
const storage = getStorage(app);

function loadYouTubeAPI() {
  return new Promise((resolve) => {
    if (window.YT && window.YT.Player) return resolve(window.YT);
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    document.body.appendChild(tag);
  });
}

export default function JustUsApp() {
  const [joined, setJoined] = useState(false);
  const [name, setName] = useState('');
  const [room, setRoom] = useState('');
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');

  const [videoUrl, setVideoUrl] = useState('');
  const [videoId, setVideoId] = useState(DEFAULT_VIDEO_ID);
  const [isCustomVideo, setIsCustomVideo] = useState(false);

  const [clientId] = useState(() => uuidv4());
  const ytPlayerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!joined || !room) return;
    const msgsCol = collection(db, `rooms/${room}/messages`);
    const q = query(msgsCol, orderBy('createdAt', 'asc'));
    const unsubMsgs = onSnapshot(q, (snap) => {
      const arr = [];
      snap.forEach(d => arr.push({ id: d.id, ...d.data() }));
      setMessages(arr);
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    });

    const videoDoc = doc(db, `rooms/${room}/state/videoState`);
    const unsubVideo = onDocSnapshot(videoDoc, (d) => {
      if (!d.exists()) return;
      const data = d.data();
      if (!data) return;
      if (data.lastClientId === clientId) return;
      const { playing, time } = data;
      if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
        const current = ytPlayerRef.current.getCurrentTime();
        if (Math.abs(current - time) > 0.7) {
          ytPlayerRef.current.seekTo(time, true);
        }
        if (playing) ytPlayerRef.current.playVideo();
        else ytPlayerRef.current.pauseVideo();
      }
    });
    return () => {
      unsubMsgs();
      unsubVideo();
    };
  }, [joined, room, clientId]);

  useEffect(() => {
    if (!joined || isCustomVideo) return;
    let mounted = true;
    loadYouTubeAPI().then((YT) => {
      if (!mounted) return;
      ytPlayerRef.current = new YT.Player('justus-player', {
        height: '360',
        width: '640',
        videoId: videoId,
        events: { onStateChange: (e) => handleYTStateChange(e) }
      });
    });
    return () => { mounted = false; };
  }, [joined, videoId, isCustomVideo]);

  function handleYTStateChange(event) {
    if (!room) return;
    const YT = window.YT;
    if (!YT) return;
    const state = event.data;
    const playing = state === 1 || state === 3;
    const time = ytPlayerRef.current?.getCurrentTime() || 0;
    const videoDocRef = doc(db, `rooms/${room}/state/videoState`);
    setDoc(videoDocRef, {
      playing: playing,
      time: time,
      lastClientId: clientId,
      updatedAt: serverTimestamp()
    }).catch(console.error);
  }

  async function sendMessage(e, imageUrl = null) {
    e?.preventDefault();
    if (!messageText.trim() && !imageUrl) return;
    const msgsCol = collection(db, `rooms/${room}/messages`);
    await addDoc(msgsCol, {
      text: messageText.trim(),
      image: imageUrl,
      sender: name,
      clientId,
      createdAt: serverTimestamp()
    });
    setMessageText('');
  }

  async function handleJoin(e) {
    e?.preventDefault();
    if (!name.trim() || !room.trim()) return alert('Please enter name and room code');
    setJoined(true);
    const videoDocRef = doc(db, `rooms/${room}/state/videoState`);
    const snap = await getDoc(videoDocRef);
    if (!snap.exists()) {
      await setDoc(videoDocRef, {
        playing: false,
        time: 0,
        lastClientId: clientId,
        updatedAt: serverTimestamp()
      });
    }
  }

  function extractYouTubeId(url) {
    const match = url.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return match ? match[1] : null;
  }

  function handleVideoSubmit(e) {
    e.preventDefault();
    if (!videoUrl.trim()) return;
    if (videoUrl.includes("youtube.com") || videoUrl.includes("youtu.be")) {
      const id = extractYouTubeId(videoUrl);
      if (id) {
        setVideoId(id);
        setIsCustomVideo(false);
      }
    } else {
      setVideoId(videoUrl);
      setIsCustomVideo(true);
    }
    setVideoUrl('');
  }

  async function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const storageRef = ref(storage, `rooms/${room}/images/${Date.now()}-${file.name}`);
      await uploadBytes(storageRef, file);
      const downloadURL = await getDownloadURL(storageRef);
      await sendMessage(null, downloadURL);
    } catch (err) {
      console.error("Upload failed:", err);
      alert("Failed to upload image");
    }
  }

  if (!joined) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="card max-w-md w-full text-center">
          <h1 className="text-4xl text-pink-600 mb-4">💫 JustUs 💫</h1>
          <p className="mb-4 text-gray-600">Enter your secret room to chat & watch together</p>
          <form onSubmit={handleJoin} className="space-y-4">
            <input className="w-full rounded-xl p-3 border border-pink-200" placeholder="Your name" value={name} onChange={e => setName(e.target.value)} />
            <input className="w-full rounded-xl p-3 border border-pink-200" placeholder="Room code (secret)" value={room} onChange={e => setRoom(e.target.value)} />
            <button type="submit" className="w-full py-3 rounded-xl text-white font-semibold" style={{background: 'linear-gradient(135deg,#ec4899,#3b82f6)'}}>Enter</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="header">
          <h2 className="text-3xl text-pink-600">Room: {room}</h2>
          <div className="text-gray-600">Hi {name} 🌸</div>
        </header>

        <main className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <section className="md:col-span-2 card">
            <form onSubmit={handleVideoSubmit} className="flex gap-2 mb-3">
              <input
                className="flex-1 rounded-xl border px-3 py-2"
                placeholder="Paste YouTube link or video URL..."
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
              />
              <button className="px-4 py-2 rounded-xl text-white font-semibold"
                style={{background: 'linear-gradient(135deg,#ec4899,#3b82f6)'}}
                type="submit">
                Play
              </button>
            </form>

            <div className="video-container aspect-video">
              {!isCustomVideo ? (
                <div id="justus-player" className="w-full h-full" />
              ) : (
                <video controls className="w-full h-full rounded-2xl">
                  <source src={videoId} type="video/mp4" />
                  Your browser does not support HTML5 video.
                </video>
              )}
            </div>
          </section>

          <aside className="chat-panel">
            <h3 className="text-lg text-pink-600 font-semibold px-3 py-2">Chat 💬</h3>
            <div className="chat-messages">
              {messages.map((m) => (
                <div key={m.id} className={m.clientId === clientId ? 'msg-me' : 'msg-other'}>
                  <div className="text-xs opacity-75">{m.sender}</div>
                  {m.text && <div>{m.text}</div>}
                  {m.image && <img src={m.image} alt="shared" className="mt-2 rounded-lg max-w-[200px]" />}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
            <form onSubmit={sendMessage} className="chat-input">
              <input value={messageText} onChange={(e) => setMessageText(e.target.value)} placeholder="Type a message..." />
              <button type="submit">Send</button>
              <button type="button" onClick={() => fileInputRef.current.click()}>📷</button>
              <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*" className="hidden" />
            </form>
          </aside>
        </main>
      </div>
    </div>
  );
}
