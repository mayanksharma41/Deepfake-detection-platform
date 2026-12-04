# AI-Powered Legal Assistant Chatbot - Implementation Guide

## Overview

This guide provides detailed implementation instructions for the AI-Powered Legal Assistant Chatbot with multi-language support (Hindi, Tamil, Telugu, Bengali, Marathi, English). The chatbot uses RAG (Retrieval-Augmented Generation) to provide accurate legal guidance based on Indian legal documents.

---

## Architecture

```
User Query → Language Detection → Translation (if needed) → Embedding → 
Vector Search → Context Retrieval → LLM Generation → Translation (if needed) → Response
```

### Components

1. **Language Service** - Detection and translation
2. **Legal Document Ingestion** - Process and index legal documents
3. **RAG Query Service** - Vector search and context retrieval
4. **Chat Session Manager** - Session and conversation history
5. **LLM Integration** - OpenAI GPT-4o for generation

---

## Implementation Steps

### Step 1: Project Structure

```
backend/
├── services/
│   ├── language_service.py
│   ├── legal_document_ingestion.py
│   ├── rag_query_service.py
│   └── chat_session_manager.py
├── api/
│   └── endpoints/
│       └── chatbot.py
└── data/
    └── legal_documents/
        ├── it_act_2000.txt
        ├── dpdp_act_2023.txt
        └── ipc_sections.txt
```

### Step 2: Language Service

```python
# backend/services/language_service.py
from langdetect import detect, DetectorFactory
from typing import Dict, Optional
from openai import AsyncOpenAI
import os

DetectorFactory.seed = 0  # For consistent results

class LanguageService:
    SUPPORTED_LANGUAGES = {
        "en": {"name": "English", "native": "English", "direction": "ltr"},
        "hi": {"name": "Hindi", "native": "हिंदी", "direction": "ltr"},
        "ta": {"name": "Tamil", "native": "தமிழ்", "direction": "ltr"},
        "te": {"name": "Telugu", "native": "తెలుగు", "direction": "ltr"},
        "bn": {"name": "Bengali", "native": "বাংলা", "direction": "ltr"},
        "mr": {"name": "Marathi", "native": "मराठी", "direction": "ltr"}
    }
    
    def __init__(self):
        self.openai_client = AsyncOpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    
    def detect_language(self, text: str) -> str:
        """Detect language of input text"""
        try:
            detected = detect(text)
            return detected if detected in self.SUPPORTED_LANGUAGES else "en"
        except:
            return "en"
    
    async def translate_text(
        self, 
        text: str, 
        target_lang: str,
        source_lang: str = "en"
    ) -> str:
        """Translate text to target language using OpenAI"""
        
        if target_lang == source_lang:
            return text
        
        target_native = self.SUPPORTED_LANGUAGES[target_lang]["native"]
        
        system_prompt = f"""You are a professional legal translator. 
        Translate the following text from {self.SUPPORTED_LANGUAGES[source_lang]['native']} 
        to {target_native}. Maintain legal terminology accuracy. 
        Preserve the meaning and tone. Return ONLY the translation."""
        
        response = await self.openai_client.chat.completions.create(
            model="gpt-4o",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": text}
            ],
            temperature=0.3
        )
        
        return response.choices[0].message.content
    
    def get_supported_languages(self) -> Dict:
        """Get list of supported languages"""
        return self.SUPPORTED_LANGUAGES
    
    def validate_language(self, lang_code: str) -> bool:
        """Validate if language is supported"""
        return lang_code in self.SUPPORTED_LANGUAGES
```

### Step 3: Legal Document Ingestion

```python
# backend/services/legal_document_ingestion.py
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_openai import OpenAIEmbeddings
from pinecone import Pinecone, ServerlessSpec
import pinecone
from typing import Dict, List
import uuid
import os
import json

class LegalDocumentIngestor:
    def __init__(self):
        self.embedder = OpenAIEmbeddings(
            model="text-embedding-3-small",
            openai_api_key=os.getenv("OPENAI_API_KEY")
        )
        
        # Initialize Pinecone
        pc = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))
        self.index_name = os.getenv("PINECONE_INDEX", "legal-documents-embeddings")
        
        # Create index if not exists
        if self.index_name not in [idx.name for idx in pc.list_indexes()]:
            pc.create_index(
                name=self.index_name,
                dimension=1536,
                metric="cosine",
                spec=ServerlessSpec(
                    cloud="aws",
                    region=os.getenv("PINECONE_ENVIRONMENT", "us-east-1-aws")
                )
            )
        
        self.index = pc.Index(self.index_name)
    
    async def ingest_document(self, document: Dict) -> str:
        """Ingest legal document into vector database"""
        
        # Split document into chunks
        chunks = self._split_document(document["content"])
        
        # Generate embeddings and upsert
        vectors = []
        for i, chunk in enumerate(chunks):
            embedding = await self.embedder.aembed_query(chunk)
            
            vector_id = f"{document['id']}_{i}"
            vectors.append({
                "id": vector_id,
                "values": embedding,
                "metadata": {
                    "title": document["title"],
                    "section": document.get("section", ""),
                    "source": document["source"],
                    "language": document.get("language", "en"),
                    "chunk_index": i,
                    "chunk_text": chunk[:500]  # Preview
                }
            })
        
        # Batch upsert (max 100 vectors per request)
        batch_size = 100
        for i in range(0, len(vectors), batch_size):
            batch = vectors[i:i + batch_size]
            self.index.upsert(vectors=batch)
        
        return f"Ingested {len(chunks)} chunks from {document['title']}"
    
    def _split_document(self, text: str, chunk_size: int = 1000, chunk_overlap: int = 200) -> List[str]:
        """Split document into semantic chunks"""
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            separators=["\n\n", "\n", ". ", " ", ""]
        )
        return splitter.split_text(text)
    
    async def ingest_multiple_documents(self, documents: List[Dict]) -> Dict:
        """Ingest multiple documents"""
        results = {}
        for doc in documents:
            result = await self.ingest_document(doc)
            results[doc["title"]] = result
        return results
    
    def delete_document(self, document_id: str):
        """Delete all chunks for a document"""
        # Query all vectors with document_id prefix
        query_result = self.index.query(
            vector=[0] * 1536,  # Dummy vector
            filter={"id": {"$regex": f"^{document_id}_"}},
            top_k=1000,
            include_metadata=False
        )
        
        # Delete all matching vectors
        ids_to_delete = [match["id"] for match in query_result["matches"]]
        if ids_to_delete:
            self.index.delete(ids=ids_to_delete)
        
        return f"Deleted {len(ids_to_delete)} chunks"
```

### Step 4: RAG Query Service

```python
# backend/services/rag_query_service.py
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from langchain.prompts import ChatPromptTemplate
from pinecone import Pinecone
from typing import Dict, List, Optional
import os
import re

class RAGQueryService:
    def __init__(self):
        self.embedder = OpenAIEmbeddings(
            model="text-embedding-3-small",
            openai_api_key=os.getenv("OPENAI_API_KEY")
        )
        
        self.llm = ChatOpenAI(
            model="gpt-4o",
            temperature=0.3,
            openai_api_key=os.getenv("OPENAI_API_KEY")
        )
        
        # Initialize Pinecone
        pc = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))
        self.index = pc.Index(os.getenv("PINECONE_INDEX", "legal-documents-embeddings"))
    
    async def query_legal_documents(
        self,
        query: str,
        language: str = "en",
        top_k: int = 5,
        domain: Optional[str] = None
    ) -> Dict:
        """Query legal documents using RAG"""
        
        # Embed query
        query_embedding = await self.embedder.aembed_query(query)
        
        # Build filter
        filter_dict = {}
        if domain:
            filter_dict["source"] = domain
        
        # Search vector database
        search_results = self.index.query(
            vector=query_embedding,
            top_k=top_k,
            include_metadata=True,
            filter=filter_dict if filter_dict else None
        )
        
        # Extract context
        context_chunks = []
        sources = []
        
        for match in search_results["matches"]:
            metadata = match["metadata"]
            context_chunks.append(
                f"{metadata['title']} - {metadata['section']}: {metadata.get('chunk_text', '')}"
            )
            sources.append({
                "title": metadata["title"],
                "section": metadata["section"],
                "source": metadata["source"],
                "score": match["score"]
            })
        
        context = "\n\n---\n\n".join(context_chunks)
        
        # Generate response using LLM
        response = await self._generate_response(
            query=query,
            context=context,
            language=language,
            sources=sources
        )
        
        return {
            "answer": response["answer"],
            "sources": sources,
            "citations": response["citations"],
            "context_used": len(context_chunks)
        }
    
    async def _generate_response(
        self,
        query: str,
        context: str,
        language: str,
        sources: List[Dict]
    ) -> Dict:
        """Generate response using LLM"""
        
        language_names = {
            "en": "English",
            "hi": "Hindi",
            "ta": "Tamil",
            "te": "Telugu",
            "bn": "Bengali",
            "mr": "Marathi"
        }
        
        system_prompt = f"""You are a legal assistant specializing in Indian cyber law. 
        Your role is to help victims of deepfake crimes understand their legal rights and options.
        
        Guidelines:
        1. Answer questions based ONLY on the provided legal context
        2. If the answer is not in the context, clearly state that you don't have that information
        3. Always cite specific sections and acts you reference
        4. Be empathetic and supportive
        5. Provide practical, actionable advice
        6. Respond in {language_names.get(language, 'English')}
        7. Include emergency contacts when relevant (Cyber Crime Helpline: 1930)
        
        Format your response with:
        - Clear headings
        - Bullet points for lists
        - Citations in format [Source: Section X]
        - Emergency contacts when applicable"""
        
        user_prompt = f"""Context from Indian legal documents:
{context}

User Question: {query}

Please provide a helpful, accurate response based on the context above."""
        
        response = await self.llm.ainvoke([
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ])
        
        # Extract citations from response
        citations = self._extract_citations(response.content)
        
        return {
            "answer": response.content,
            "citations": citations
        }
    
    def _extract_citations(self, text: str) -> List[str]:
        """Extract legal citations from response"""
        citation_pattern = r'\[(Source: [^\]]+)\]'
        citations = re.findall(citation_pattern, text)
        return citations
    
    async def generate_greeting(
        self,
        language: str = "en",
        topic: Optional[str] = None
    ) -> Dict:
        """Generate initial greeting for chat session"""
        
        greetings = {
            "en": "Hello! I'm your legal assistant. I can help you with Indian cyber laws, FIR filing procedures, evidence collection, and your legal rights regarding deepfake crimes. How can I assist you today?",
            "hi": "नमस्ते! मैं आपका कानूनी सहायक हूं। मैं आपको भारतीय साइबर कानून, FIR दायर करने की प्रक्रिया, सबूत एकत्र करने और डीपफेक अपराधों के संबंध में आपके कानूनी अधिकारों में मदद कर सकता हूं। आज मैं आपकी कैसे सहायता कर सकता हूं?",
            "ta": "வணக்கம்! நான் உங்கள் சட்ட உதவியாளர். இந்திய சைபர் சட்டங்கள், FIR தாக்கல் செய்வது, ஆதாரங்களை சேகரிப்பது மற்றும் டீப்ஃபேக் குற்றங்கள் தொடர்பான உங்கள் சட்ட உரிமைகள் குறித்து நான் உங்களுக்கு உதவ முடியும். நான் எப்படி உங்களுக்கு உதவ முடியும்?",
            "te": "హలో! నేను మీ న్యాయ సహాయకుడిని. భారతీయ సైబర్ చట్టాలు, FIR దాఖలు చేయడం, ఆధారాలను సేకరించడం మరియు డీప్‌ఫేక్ నేరాలకు సంబంధించి మీ చట్టపరమైన హక్కుల గురించి నేను మీకు సహాయం చేయగలను. నేను మీకు ఎలా సహాయం చేయగలను?",
            "bn": "হ্যালো! আমি আপনার আইনি সহায়ক। আমি ভারতীয সাইবার আইন, এফআইআর দায়ের করা, প্রমাণ সংগ্রহ এবং ডিপফেক অপরাধ সম্পর্কিত আপনার আইনি অধিকার সম্পর্কে আপনাকে সাহায্য করতে পারি। আমি কীভাবে আপনাকে সাহায্য করতে পারি?",
            "mr": "नमस्कार! मी तुमचा कायदेशीर सहाय्यक आहे. मी भारतीय सायबर कायदा, एफआयआर दाखल करणे, पुराव्या गोळा करणे आणि डीपफेक गुन्ह्यांशी संबंधित तुमच्या कायदेशीर हक्कांबद्दल तुम्हाला मदत करू शकतो. मी तुम्हाला कशी मदत करू शकतो?"
        }
        
        greeting_text = greetings.get(language, greetings["en"])
        
        if topic:
            greeting_text += f"\n\nI see you're interested in {topic}. Let me help you with that."
        
        return {
            "answer": greeting_text,
            "citations": []
        }
```

### Step 5: Chat Session Manager

```python
# backend/services/chat_session_manager.py
from motor.motor_asyncio import AsyncIOMotorClient
from datetime import datetime, timedelta
from typing import Dict, List, Optional
import uuid
import os

class ChatSessionManager:
    def __init__(self):
        self.mongodb_url = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
        self.client = AsyncIOMotorClient(self.mongodb_url)
        self.db = self.client.deepguard
        self.collection = self.db.chat_history
    
    async def create_session(
        self,
        user_id: str,
        language: str,
        topic: Optional[str] = None,
        case_id: Optional[str] = None
    ) -> str:
        """Create new chat session"""
        
        session = {
            "user_id": user_id,
            "session_id": str(uuid.uuid4()),
            "language": language,
            "messages": [],
            "context": {
                "topic": topic,
                "case_id": case_id,
                "legal_domain": self._infer_domain(topic)
            },
            "created_at": datetime.utcnow(),
            "updated_at": datetime.utcnow(),
            "expires_at": datetime.utcnow() + timedelta(days=7)  # 7-day retention
        }
        
        await self.collection.insert_one(session)
        return session["session_id"]
    
    async def add_message(
        self,
        session_id: str,
        role: str,
        content: str,
        citations: Optional[List[str]] = None
    ):
        """Add message to session"""
        
        message = {
            "role": role,
            "content": content,
            "timestamp": datetime.utcnow(),
            "citations": citations or []
        }
        
        await self.collection.update_one(
            {"session_id": session_id},
            {
                "$push": {"messages": message},
                "$set": {"updated_at": datetime.utcnow()}
            }
        )
    
    async def get_session_history(self, session_id: str) -> Optional[Dict]:
        """Get full session history"""
        
        session = await self.collection.find_one({"session_id": session_id})
        
        if session:
            # Convert ObjectId to string
            session["_id"] = str(session["_id"])
        
        return session
    
    async def get_user_sessions(
        self,
        user_id: str,
        limit: int = 10
    ) -> List[Dict]:
        """Get all sessions for a user"""
        
        cursor = self.collection.find(
            {"user_id": user_id}
        ).sort("created_at", -1).limit(limit)
        
        sessions = await cursor.to_list(length=limit)
        
        # Convert ObjectIds
        for session in sessions:
            session["_id"] = str(session["_id"])
        
        return sessions
    
    async def delete_session(self, session_id: str):
        """Delete a session"""
        await self.collection.delete_one({"session_id": session_id})
    
    async def cleanup_expired_sessions(self):
        """Delete sessions older than 7 days"""
        expiry_date = datetime.utcnow() - timedelta(days=7)
        result = await self.collection.delete_many({
            "expires_at": {"$lt": expiry_date}
        })
        return result.deleted_count
    
    def _infer_domain(self, topic: Optional[str]) -> Optional[str]:
        """Infer legal domain from topic"""
        if not topic:
            return None
        
        topic_lower = topic.lower()
        
        if any(word in topic_lower for word in ["fir", "police", "complaint"]):
            return "procedural"
        elif any(word in topic_lower for word in ["it act", "section", "law"]):
            return "statutory"
        elif any(word in topic_lower for word in ["evidence", "proof", "document"]):
            return "evidentiary"
        elif any(word in topic_lower for word in ["takedown", "remove", "platform"]):
            return "remedial"
        
        return "general"
```

### Step 6: API Endpoints

```python
# backend/api/endpoints/chatbot.py
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

from backend.services.language_service import LanguageService
from backend.services.rag_query_service import RAGQueryService
from backend.services.chat_session_manager import ChatSessionManager
from backend.core.auth import get_current_user
from backend.models.user import User

router = APIRouter(prefix="/chatbot", tags=["chatbot"])

# Pydantic models
class CreateSessionRequest(BaseModel):
    language: str = "en"
    topic: Optional[str] = None
    case_id: Optional[str] = None

class SendMessageRequest(BaseModel):
    session_id: str
    message: str

class QueryLegalRequest(BaseModel):
    query: str
    language: str = "en"
    domain: Optional[str] = None

# Initialize services
language_service = LanguageService()
rag_service = RAGQueryService()
session_manager = ChatSessionManager()

@router.post("/session")
async def create_chat_session(
    request: CreateSessionRequest,
    current_user: User = Depends(get_current_user)
):
    """Create new chat session"""
    
    # Validate language
    if not language_service.validate_language(request.language):
        raise HTTPException(400, "Unsupported language")
    
    # Create session
    session_id = await session_manager.create_session(
        user_id=str(current_user.id),
        language=request.language,
        topic=request.topic,
        case_id=request.case_id
    )
    
    # Generate initial greeting
    greeting = await rag_service.generate_greeting(
        language=request.language,
        topic=request.topic
    )
    
    # Add greeting to session
    await session_manager.add_message(
        session_id,
        "assistant",
        greeting["answer"],
        greeting.get("citations", [])
    )
    
    return {
        "session_id": session_id,
        "initial_message": greeting,
        "language": request.language
    }

@router.post("/message")
async def send_chat_message(
    request: SendMessageRequest,
    current_user: User = Depends(get_current_user)
):
    """Send message and get response"""
    
    # Get session
    session = await session_manager.get_session_history(request.session_id)
    if not session:
        raise HTTPException(404, "Session not found")
    
    # Verify session belongs to user
    if session["user_id"] != str(current_user.id):
        raise HTTPException(403, "Access denied")
    
    # Detect language if needed
    detected_lang = language_service.detect_language(request.message)
    
    # Translate to English if not English
    query = request.message
    if detected_lang != "en":
        query = await language_service.translate_text(
            request.message,
            target_lang="en",
            source_lang=detected_lang
        )
    
    # Add user message
    await session_manager.add_message(request.session_id, "user", request.message)
    
    # Query legal documents
    response = await rag_service.query_legal_documents(
        query=query,
        language=session["language"],
        domain=session["context"].get("legal_domain")
    )
    
    # Translate response if needed
    if session["language"] != "en":
        response["answer"] = await language_service.translate_text(
            response["answer"],
            target_lang=session["language"],
            source_lang="en"
        )
    
    # Add assistant response
    await session_manager.add_message(
        request.session_id,
        "assistant",
        response["answer"],
        response.get("citations", [])
    )
    
    return response

@router.get("/history/{session_id}")
async def get_chat_history(
    session_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get full conversation history"""
    
    session = await session_manager.get_session_history(session_id)
    
    if not session:
        raise HTTPException(404, "Session not found")
    
    if session["user_id"] != str(current_user.id):
        raise HTTPException(403, "Access denied")
    
    return session

@router.get("/sessions")
async def get_user_sessions(
    limit: int = 10,
    current_user: User = Depends(get_current_user)
):
    """Get all sessions for current user"""
    
    sessions = await session_manager.get_user_sessions(
        user_id=str(current_user.id),
        limit=limit
    )
    
    return {"sessions": sessions}

@router.get("/languages")
async def get_supported_languages():
    """Get list of supported languages"""
    
    return language_service.get_supported_languages()

@router.post("/query-legal")
async def query_legal_direct(
    request: QueryLegalRequest,
    current_user: User = Depends(get_current_user)
):
    """Direct query to legal documents (RAG)"""
    
    if not language_service.validate_language(request.language):
        raise HTTPException(400, "Unsupported language")
    
    response = await rag_service.query_legal_documents(
        query=request.query,
        language=request.language,
        domain=request.domain
    )
    
    return response

@router.delete("/session/{session_id}")
async def delete_chat_session(
    session_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete a chat session"""
    
    session = await session_manager.get_session_history(session_id)
    
    if not session:
        raise HTTPException(404, "Session not found")
    
    if session["user_id"] != str(current_user.id):
        raise HTTPException(403, "Access denied")
    
    await session_manager.delete_session(session_id)
    
    return {"message": "Session deleted"}
```

### Step 7: Legal Document Data Preparation

Create sample legal documents for ingestion:

```python
# backend/scripts/ingest_legal_documents.py
import asyncio
from backend.services.legal_document_ingestion import LegalDocumentIngestor

async def ingest_documents():
    ingestor = LegalDocumentIngestor()
    
    documents = [
        {
            "id": "it_act_66e",
            "title": "IT Act 2000 - Section 66E: Violation of Privacy",
            "content": """
            Section 66E in The Information Technology Act, 2000
            66E. Punishment for violation of privacy.—Whoever, intentionally or knowingly captures, 
            publishes or transmits the image of a private area of any person without his or her consent, 
            under circumstances violating the privacy of that person, shall be punished with imprisonment 
            which may extend to three years or with fine not exceeding two lakh rupees, or with both.
            
            Explanation.—For the purposes of this section,—
            (a) "private area" means the naked or undergarment clad genitals, pubic area, buttocks or 
                female breast;
            (b) "capture", with respect to an image, means to videotape, photograph, film or record by 
                any means or to store such image by any means including storing in computer memory or 
                any other electronic storage device;
            (c) "publish" means reproduction of the image in the printed form or to make available 
                such image to the public by any means including display in a computer network or 
                internet or by any other means;
            (d) "transmit" means to electronically send such image to any person including through 
                computer resource, communication device or any other electronic device.
            """,
            "source": "it_act",
            "section": "66E",
            "language": "en"
        },
        {
            "id": "it_act_67",
            "title": "IT Act 2000 - Section 67: Obscene Electronic Material",
            "content": """
            Section 67 in The Information Technology Act, 2000
            67. Punishment for publishing or transmitting obscene material in electronic form.—
            Whoever publishes or transmits or causes to be published or transmitted in the electronic 
            form, any material which is lascivious or appeals to the prurient interest or if its effect 
            is such as to tend to deprave and corrupt persons who are likely, having regard to all 
            relevant circumstances, to read, see or hear the matter contained or embodied in it, 
            shall be punished on first conviction with imprisonment of either description for a term 
            which may extend to three years and with fine which may extend to five lakh rupees and in 
            the event of a second or subsequent conviction with imprisonment of either description for 
            a term which may extend to five years and with fine which may extend to ten lakh rupees.
            """,
            "source": "it_act",
            "section": "67",
            "language": "en"
        },
        {
            "id": "dpdp_act_4",
            "title": "DPDP Act 2023 - Section 4: Lawful Processing",
            "content": """
            Section 4 in the Digital Personal Data Protection Act, 2023
            4. Processing of personal data.—(1) Personal data may be processed only for a lawful purpose 
            upon consent of the Data Principal to be informed clearly in a manner which is easily 
            accessible and understandable to the Data Principal.
            
            (2) The Data Principal shall have the right to give, manage, withdraw, or deny consent at 
            any time.
            
            (3) Consent shall be free, specific, informed, unconditional and unambiguous and shall be 
            given by a clear affirmative action.
            
            (4) The Data Fiduciary shall not process personal data of a child unless such processing is 
            done in a manner that is verifiably safe for the child and is in the best interests of the 
            child.
            
            (5) The Data Fiduciary shall not process personal data of a person with disability unless 
            such processing is done in a manner that is verifiably safe for such person and is in the 
            best interests of such person.
            """,
            "source": "dpdp_act",
            "section": "4",
            "language": "en"
        }
    ]
    
    results = await ingestor.ingest_multiple_documents(documents)
    print("Ingestion Results:")
    for title, result in results.items():
        print(f"{title}: {result}")

if __name__ == "__main__":
    asyncio.run(ingest_documents())
```

---

## Testing

```python
# tests/test_chatbot.py
import pytest
from backend.services.language_service import LanguageService
from backend.services.rag_query_service import RAGQueryService

def test_language_detection():
    service = LanguageService()
    
    assert service.detect_language("Hello") == "en"
    assert service.detect_language("नमस्ते") == "hi"
    assert service.detect_language("வணக்கம்") == "ta"

def test_language_validation():
    service = LanguageService()
    
    assert service.validate_language("en") == True
    assert service.validate_language("hi") == True
    assert service.validate_language("fr") == False

@pytest.mark.asyncio
async def test_rag_query():
    service = RAGQueryService()
    
    response = await service.query_legal_documents(
        query="What is Section 66E of IT Act?",
        language="en"
    )
    
    assert "answer" in response
    assert "sources" in response
    assert len(response["sources"]) > 0
```

---

## Performance Optimization

1. **Vector Caching**: Cache query embeddings for common questions
2. **Batch Ingestion**: Process multiple documents simultaneously
3. **Connection Pooling**: Reuse database connections
4. **Response Streaming**: Stream LLM responses for better UX

---

## Deployment Considerations

1. **Pinecone Index**: Ensure sufficient capacity (starts free, scales as needed)
2. **OpenAI Rate Limits**: Monitor API usage and implement rate limiting
3. **Session Cleanup**: Run periodic cleanup of expired sessions
4. **Language Support**: Add more languages as needed

---

**Estimated Implementation Time**: 2 hours
**Dependencies**: langchain, openai, pinecone-client, langdetect, motor
