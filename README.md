# **VictorIA – Connect 4 AI (MCTS + Heurísticas)**

Este repositorio contiene el agente inteligente **VictorIA**, desarrollado para jugar **Conecta 4** mediante un enfoque evolutivo de versiones (V0 → V4).
La versión final integrada en el juego es **policy.py**, basada en **MCTS guiado por heurísticas tácticas**.

Incluye una interfaz gráfica interactiva creada en Pygame (`play_vs_policy.py`) que permite jugar contra la IA.

---

## 🎥 **Presentación del Proyecto (Canva)**

[https://www.canva.com/design/DAG5k6Gvu8E/zU_7COlVSSuiwEGmejyxeA/view?utm_content=DAG5k6Gvu8E&utm_campaign=designshare&utm_medium=link2&utm_source=uniquelinks&utlId=ha5d2b82af2](https://www.canva.com/design/DAG5k6Gvu8E/zU_7COlVSSuiwEGmejyxeA/view?utm_content=DAG5k6Gvu8E&utm_campaign=designshare&utm_medium=link2&utm_source=uniquelinks&utlId=ha5d2b82af2)

---

## 📦 **Contenido del Repositorio**

```
/policyV0.py      # Versión inicial: baseline sin IA real
/policyV1.py
/policyV2.py
/policyV3.py
/policyV4.py      # Versión final de investigación con heurísticas
/policy.py        # Política final integrada al juego
/play_vs_policy.py  # Interfaz gráfica (pygame)
/entrega.ipynb     # Notebook final del proyecto
/highlight.md       # Aportes principales del equipo
```

---

## 🎮 **Guía de Uso (Breve)**

### **1. Requisitos previos**

Asegúrate de instalar las dependencias:

```bash
pip install pygame numpy
```

Python recomendado: **3.9 o superior**.

---

### **2. Ejecutar el juego contra la IA**

Desde la raíz del proyecto:

```bash
python play_vs_policy.py
```

Esto abrirá la interfaz visual “Connect 4 – VictorIA Edition”.

---

### **3. Controles básicos**

**En el menú principal:**

* **JUGAR PRIMERO** → Juegas como ROJO
* **JUGAR SEGUNDO** → Juegas como AMARILLO

**Durante la partida:**

* Haz clic en una columna para dejar caer tu ficha.
* La IA responde automáticamente usando la estrategia implementada en `policy.py`.

**Botones inferiores:**

* 🔄 *Reiniciar partida*
* 🏠 *Volver al menú*
* ❌ *Salir del juego*

---

## 🤖 **Funcionamiento de la IA (Resumen)**

La política final (`policy.py`) implementa:

* **Monte Carlo Tree Search (MCTS)**
* **Selección UCB1**
* **Simulaciones por estado (400)**
* **Heurísticas tácticas avanzadas**:

  * detección de victorias inmediatas,
  * bloqueos críticos,
  * evaluación táctica de alineaciones,
  * prevención de trampas del oponente.

Las versiones V0–V4 representan el proceso evolutivo del agente.
La versión 5 se planteó, pero no alcanzó tiempo para completarla.

---

## 🧠 **Objetivo del Proyecto**

Desarrollar un agente capaz de jugar Conecta 4 de manera competente, usando métodos de AI clásicos y técnicas de búsqueda de decisiones.