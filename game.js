/*
  3D Ultra Realistic Mobile Racing Game
  - Uses Three.js for 3D rendering
  - 40 cars, 19 tracks
  - Realistic physics and mobile-friendly controls
*/

(() => {
  const canvas = document.getElementById('gameCanvas');
  let scene, camera, renderer, controls;
  let cars = [];
  let tracks = [];
  let currentCar = null;
  let currentTrack = null;
  let raceInProgress = false;
  let lapCount = 3;
  let currentLap = 0;
  let position = 1;
  let startTime = 0;
  let elapsedTime = 0;

  const loadingScreen = document.getElementById('loadingScreen');
  const carSelector = document.getElementById('carSelector');
  const trackSelector = document.getElementById('trackSelector');
  const startRaceBtn = document.getElementById('startRace');
  const raceUI = document.getElementById('raceUI');
  const menu = document.getElementById('menu');
  const lapCounter = document.getElementById('lapCounter');
  const positionDisplay = document.getElementById('position');
  const timerDisplay = document.getElementById('timer');
  const quitRaceBtn = document.getElementById('quitRace');

  // View parameters
  const VIEW_DISTANCE = 2500;

  // Simplified seed data for demonstration
  function createCarData() {
    const carData = [];
    for (let i = 1; i <= 40; i++) {
      carData.push({
        id: `car${i}`,
        name: `Speedster ${i}`,
        modelColor: `hsl(${(i * 9) % 360}, 70%, 50%)`,
        maxSpeed: 260 + i * 2,
        acceleration: 12 + (i % 5) * 2,
        handling: 0.9 - (i % 10) * 0.02
      });
    }
    return carData;
  }

  function createTrackData() {
    const trackData = [];
    for (let i = 1; i <= 19; i++) {
      trackData.push({
        id: `track${i}`,
        name: `Desert Rally ${i}`,
        length: 5000 + i * 1200,
        turns: 10 + i,
        scenery: 'Desert landscape with rocks and cacti'
      });
    }
    return trackData;
  }

  // Initialize Three.js scene
  function initThree() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1, 5000);
    camera.position.set(0, 5, 15);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000);

    // Ambient and directional lights
    const ambientLight = new THREE.AmbientLight(0x707070);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 10, 7);
    scene.add(directionalLight);

    // For debugging or camera control
    //controls = new THREE.OrbitControls(camera, renderer.domElement);
    //controls.target.set(0, 0, 0);
    //controls.update();

    window.addEventListener('resize', onWindowResize);
  }

  function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // Create simple vehicle mesh (placeholder for real model)
  function createCarMesh(color) {
    const group = new THREE.Group();

    // Car body
    const bodyGeometry = new THREE.BoxGeometry(2, 0.5, 5);
    const bodyMaterial = new THREE.MeshStandardMaterial({ color });
    const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
    bodyMesh.position.y = 0.5;
    group.add(bodyMesh);

    // Wheels
    const wheelGeometry = new THREE.CylinderGeometry(0.5, 0.5, 0.4, 24);
    const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x222222 });

    function createWheel(x, z) {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.2, z);
      return wheel;
    }

    group.add(createWheel(-1, 1.8));
    group.add(createWheel(1, 1.8));
    group.add(createWheel(-1, -1.8));
    group.add(createWheel(1, -1.8));

    return group;
  }

  // Create simple flat track (placeholder for real track mesh)
  function createTrackMesh(length) {
    const trackGeometry = new THREE.PlaneGeometry(12, length, 1, 4);
    const trackMaterial = new THREE.MeshStandardMaterial({ color: 0x333333 });
    const track = new THREE.Mesh(trackGeometry, trackMaterial);
    track.rotation.x = -Math.PI / 2;
    track.position.z = length / 2;
    return track;
  }

  // Controls: touch and tilt
  let touchState = { x: 0, startX: null };
  function setupControls() {
    // Left and right drag
    canvas.addEventListener('touchstart', e => {
      if (e.touches.length === 1) {
        touchState.startX = e.touches[0].clientX;
      }
    }, { passive: true });

    canvas.addEventListener('touchmove', e => {
      if (e.touches.length === 1 && touchState.startX !== null) {
        touchState.x = e.touches[0].clientX - touchState.startX;
      }
    }, { passive: true });

    canvas.addEventListener('touchend', e => {
      touchState.startX = null;
      touchState.x = 0;
    });

    // Device tilt controls
    window.addEventListener('deviceorientation', e => {
      if (e.gamma !== null) {
        // gamma is left to right tilt in degrees (-90 to 90)
        let tilt = e.gamma / 45; // normalize to roughly -2 to 2
        tilt = Math.min(Math.max(tilt, -1), 1);
        touchState.x = tilt * 50; // map tilt to px delta size
      }
    });
  }

  // Race state and physics
  let velocity = 0;
  let positionX = 0;
  let positionZ = 0;
  let acceleration = 0;
  let maxSpeed = 0;
  let handling = 0;
  let trackLength = 0;

  // Timing
  let lastFrameTime = 0;

  function resetRace() {
    currentLap = 0;
    positionX = 0;
    positionZ = 0;
    velocity = 0;
    lapCounter.textContent = `Lap ${currentLap} / ${lapCount}`;
    positionDisplay.textContent = `Position: 1 / 8`;
    timerDisplay.textContent = '00:00.000';
  }

  // Main race loop
  function animate(timestamp) {
    if (!lastFrameTime) lastFrameTime = timestamp;
    const delta = (timestamp - lastFrameTime) / 1000;
    lastFrameTime = timestamp;

    if (raceInProgress) {
      // Update physics
      acceleration = 10; // constant acceleration at start

      // Update velocity
      velocity += acceleration * delta;
      if (velocity > maxSpeed) velocity = maxSpeed;

      // Steering based on touchState.x
      positionX += (touchState.x / 100) * handling;
      if (positionX < -5) positionX = -5;
      if (positionX > 5) positionX = 5;

      // Move car forward
      positionZ += velocity * delta;

      // Check lap count and finish
      if (positionZ >= trackLength) {
        positionZ -= trackLength;
        currentLap++;
        if (currentLap >= lapCount) {
          raceInProgress = false;
          endRace();
        } else {
          lapCounter.textContent = `Lap ${currentLap} / ${lapCount}`;
        }
      }

      // Update UI timer
      elapsedTime = (performance.now() - startTime) / 1000;
      timerDisplay.textContent = formatTime(elapsedTime);

      // Update car position in scene
      if (currentCar) {
        currentCar.position.x = positionX;
        currentCar.position.z = -positionZ;
      }

      // Update camera to follow car
      camera.position.x += (positionX - camera.position.x) * 0.1;
      camera.position.z = currentCar.position.z + 15;
      camera.lookAt(currentCar.position);
    }

    renderer.render(scene, camera);
    //controls?.update();
    requestAnimationFrame(animate);
  }

  function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 1000);
    return `${mins.toString().padStart(2,'0')}:${secs.toString().padStart(2,'0')}.${ms.toString().padStart(3,'0')}`;
  }

  function endRace() {
    alert(`Race finished! Your time: ${formatTime(elapsedTime)}`);
    raceUI.hidden = true;
    menu.hidden = false;
  }

  // Populate selectors
  const carsData = createCarData();
  const tracksData = createTrackData();

  function populateSelectors() {
    carsData.forEach(car => {
      const item = document.createElement('div');
      item.className = 'item';
      item.textContent = car.name;
      item.style.backgroundColor = car.modelColor;
      item.tabIndex = 0;
      item.addEventListener('click', () => {
        selectCar(car.id);
      });
      carSelector.appendChild(item);
    });

    tracksData.forEach(track => {
      const item = document.createElement('div');
      item.className = 'item';
      item.textContent = track.name;
      item.tabIndex = 0;
      item.addEventListener('click', () => {
        selectTrack(track.id);
      });
      trackSelector.appendChild(item);
    });
  }

  // Selection handlers
  function selectCar(id) {
    if (currentCar) {
      scene.remove(currentCar);
      currentCar.geometry?.dispose();
      // Remove all meshes in the group
      if (currentCar.children) {
        currentCar.children.forEach(child => {
          child.geometry?.dispose();
          child.material?.dispose();
        });
      }
      currentCar = null;
    }
    const carData = carsData.find(c => c.id === id);
    if (!carData) return;
    currentCar = createCarMesh(carData.modelColor);
    scene.add(currentCar);
    maxSpeed = carData.maxSpeed;
    handling = carData.handling;

    // Mark selected in UI
    Array.from(carSelector.children).forEach(child => {
      child.classList.toggle('selected', child.textContent === carData.name);
    });
  }

  function selectTrack(id) {
    if (currentTrack) {
      scene.remove(currentTrack);
      currentTrack.geometry.dispose();
      currentTrack.material.dispose();
      currentTrack = null;
    }
    const trackData = tracksData.find(t => t.id === id);
    if (!trackData) return;
    currentTrack = createTrackMesh(trackData.length);
    scene.add(currentTrack);
    trackLength = trackData.length;

    // Mark selected in UI
    Array.from(trackSelector.children).forEach(child => {
      child.classList.toggle('selected', child.textContent === trackData.name);
    });
  }

  startRaceBtn.addEventListener('click', () => {
    if (!currentCar || !currentTrack) {
      alert('Please select a car and a track before starting the race.');
      return;
    }
    raceInProgress = true;
    menu.hidden = true;
    raceUI.hidden = false;
    lapCounter.textContent = `Lap 0 / ${lapCount}`;
    positionDisplay.textContent = `Position: 1 / 8`;
    timerDisplay.textContent = '00:00.000';
    currentLap = 0;
    startTime = performance.now();
    positionX = 0;
    positionZ = 0;
    velocity = 0;
  });

  quitRaceBtn.addEventListener('click', () => {
    raceInProgress = false;
    raceUI.hidden = true;
    menu.hidden = false;
    if (currentCar) {
      currentCar.position.set(0, 0, 0);
    }
  });

  // Initialization
  function init() {
    loadingScreen.style.display = 'flex';
    initThree();
    populateSelectors();
    setupControls();
    loadingScreen.style.display = 'none';

    requestAnimationFrame(animate);
  }

  init();

})();
