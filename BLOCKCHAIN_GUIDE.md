# Blockchain-Based Immutable Evidence Vault - Implementation Guide

## Overview

This guide provides detailed implementation instructions for the Blockchain-Based Immutable Evidence Vault feature. This feature stores evidence report hashes on the Polygon blockchain, generates NFTs for each evidence report, and provides smart contract verification with QR codes.

---

## Architecture

```
Evidence → SHA-256 Hash → IPFS Storage → Smart Contract → 
NFT Minting → Transaction Hash → QR Code Generation → Verification
```

### Components

1. **Smart Contract (Solidity)** - Evidence vault on Polygon
2. **IPFS Service** - Decentralized file storage
3. **Blockchain Service (Python)** - Contract interaction
4. **QR Code Generator** - Verification QR codes
5. **Verification Service** - On-chain verification

---

## Implementation Steps

### Step 1: Smart Contract Development

#### Create Solidity Contract

```solidity
// contracts/EvidenceVault.sol
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Counters.sol";

contract EvidenceVault is ERC721, ERC721URIStorage, Ownable {
    using Counters for Counters.Counter;
    
    Counters.Counter private _tokenIdCounter;
    
    struct Evidence {
        uint256 tokenId;
        address submitter;
        string ipfsHash;
        string fileHash; // SHA-256
        uint256 timestamp;
        string metadata; // JSON string
        bool verified;
    }
    
    mapping(uint256 => Evidence) public evidences;
    mapping(string => uint256) public fileHashToTokenId;
    
    event EvidenceStored(
        uint256 indexed tokenId,
        address indexed submitter,
        string ipfsHash,
        string fileHash
    );
    
    event EvidenceVerified(uint256 indexed tokenId, bool verified);
    
    constructor() ERC721("DeepGuard Evidence", "DGEV") Ownable(msg.sender) {}
    
    function storeEvidence(
        string memory _ipfsHash,
        string memory _fileHash,
        string memory _metadata
    ) public returns (uint256) {
        // Check if evidence already exists
        require(fileHashToTokenId[_fileHash] == 0, "Evidence already stored");
        
        uint256 tokenId = _tokenIdCounter.current();
        _tokenIdCounter.increment();
        
        // Mint NFT
        _safeMint(msg.sender, tokenId);
        _setTokenURI(tokenId, _metadata);
        
        // Store evidence data
        evidences[tokenId] = Evidence({
            tokenId: tokenId,
            submitter: msg.sender,
            ipfsHash: _ipfsHash,
            fileHash: _fileHash,
            timestamp: block.timestamp,
            metadata: _metadata,
            verified: false
        });
        
        fileHashToTokenId[_fileHash] = tokenId;
        
        emit EvidenceStored(tokenId, msg.sender, _ipfsHash, _fileHash);
        
        return tokenId;
    }
    
    function verifyEvidence(uint256 _tokenId) public view returns (
        uint256 id,
        address submitter,
        string memory ipfsHash,
        string memory fileHash,
        uint256 timestamp,
        string memory metadata,
        bool verified
    ) {
        Evidence memory ev = evidences[_tokenId];
        require(ev.tokenId != 0, "Evidence not found");
        
        return (
            ev.tokenId,
            ev.submitter,
            ev.ipfsHash,
            ev.fileHash,
            ev.timestamp,
            ev.metadata,
            ev.verified
        );
    }
    
    function verifyByFileHash(string memory _fileHash) public view returns (uint256) {
        return fileHashToTokenId[_fileHash];
    }
    
    function verifyEvidenceBySubmitter(address _submitter) public view returns (uint256[] memory) {
        uint256[] memory tokenIds = new uint256[](_tokenIdCounter.current());
        uint256 count = 0;
        
        for (uint256 i = 1; i <= _tokenIdCounter.current(); i++) {
            if (evidences[i].submitter == _submitter) {
                tokenIds[count] = i;
                count++;
            }
        }
        
        // Resize array
        uint256[] memory result = new uint256[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = tokenIds[i];
        }
        
        return result;
    }
    
    function markAsVerified(uint256 _tokenId) public onlyOwner {
        require(evidences[_tokenId].tokenId != 0, "Evidence not found");
        evidences[_tokenId].verified = true;
        emit EvidenceVerified(_tokenId, true);
    }
    
    function tokenURI(uint256 tokenId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }
    
    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
```

#### Hardhat Configuration

```javascript
// hardhat.config.js
require("@nomicfoundation/hardhat-toolbox");

module.exports = {
  solidity: {
    version: "0.8.20",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200
      }
    }
  },
  networks: {
    polygon_mumbai: {
      url: process.env.POLYGON_MUMBAI_RPC_URL || "https://rpc-mumbai.maticvigil.com",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []
    },
    polygon_mainnet: {
      url: process.env.POLYGON_MAINNET_RPC_URL,
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []
    }
  },
  etherscan: {
    apiKey: process.env.POLYGONSCAN_API_KEY
  }
};
```

#### Deployment Script

```javascript
// scripts/deploy.js
const hre = require("hardhat");

async function main() {
  console.log("Deploying EvidenceVault contract...");
  
  const EvidenceVault = await hre.ethers.getContractFactory("EvidenceVault");
  const evidenceVault = await EvidenceVault.deploy();
  
  await evidenceVault.waitForDeployment();
  
  console.log("EvidenceVault deployed to:", await evidenceVault.getAddress());
  
  // Verify on Polygonscan (optional)
  if (hre.network.name !== "hardhat" && hre.network.name !== "localhost") {
    console.log("Waiting for block confirmations...");
    await evidenceVault.deploymentTransaction().wait(6);
    
    console.log("Verifying contract on Polygonscan...");
    await hre.run("verify:verify", {
      address: await evidenceVault.getAddress(),
      constructorArguments: []
    });
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
```

#### Deploy to Polygon Mumbai

```bash
# Install dependencies
npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox @openzeppelin/contracts

# Initialize Hardhat project
npx hardhat init

# Add contract to contracts/ directory

# Compile
npx hardhat compile

# Deploy to Mumbai testnet
npx hardhat run scripts/deploy.js --network polygon_mumbai

# Save contract address and ABI to backend/.env
```

### Step 2: IPFS Integration

```python
# backend/services/ipfs_service.py
import ipfshttpclient
from typing import Dict, Optional
import os
import json
import hashlib

class IPFSService:
    def __init__(self):
        self.client = ipfshttpclient.connect(
            os.getenv("IPFS_URL", "https://ipfs.infura.io:5001")
        )
    
    async def upload_file(self, file_content: bytes, filename: str) -> str:
        """Upload file to IPFS"""
        
        # Add file to IPFS
        res = self.client.add_bytes(file_content)
        ipfs_hash = res["Hash"]
        
        return ipfs_hash
    
    async def upload_metadata(self, metadata: Dict) -> str:
        """Upload metadata JSON to IPFS"""
        
        metadata_json = json.dumps(metadata, indent=2)
        metadata_bytes = metadata_json.encode("utf-8")
        
        res = self.client.add_bytes(metadata_bytes)
        ipfs_hash = res["Hash"]
        
        return ipfs_hash
    
    async def upload_evidence_package(
        self,
        file_content: bytes,
        metadata: Dict
    ) -> Dict:
        """Upload complete evidence package to IPFS"""
        
        # Upload file
        file_hash = await self.upload_file(file_content, "evidence_file")
        
        # Upload metadata
        metadata_hash = await self.upload_metadata(metadata)
        
        return {
            "file_ipfs_hash": file_hash,
            "metadata_ipfs_hash": metadata_hash,
            "ipfs_gateway_url": f"https://ipfs.io/ipfs/{file_hash}"
        }
    
    def get_ipfs_url(self, ipfs_hash: str) -> str:
        """Get IPFS gateway URL"""
        return f"https://ipfs.io/ipfs/{ipfs_hash}"
```

### Step 3: Blockchain Service (Python)

```python
# backend/services/blockchain_service.py
from web3 import Web3
from web3.middleware import get_signing_middleware
from eth_account import Account
import json
import os
from typing import Dict, Optional

class BlockchainService:
    def __init__(self):
        # Connect to Polygon Mumbai
        self.w3 = Web3(Web3.HTTPProvider(
            os.getenv("POLYGON_RPC_URL", "https://rpc-mumbai.maticvigil.com")
        ))
        
        if not self.w3.is_connected():
            raise Exception("Failed to connect to blockchain")
        
        # Load account
        self.private_key = os.getenv("BLOCKCHAIN_PRIVATE_KEY")
        self.account = Account.from_key(self.private_key)
        self.w3.middleware_onion.add(get_signing_middleware(self.account))
        
        # Load contract
        self.contract_address = os.getenv("CONTRACT_ADDRESS")
        with open("backend/contracts/EvidenceVault.json", "r") as f:
            contract_abi = json.load(f)["abi"]
        
        self.contract = self.w3.eth.contract(
            address=self.contract_address,
            abi=contract_abi
        )
    
    async def store_evidence(
        self,
        file_hash: str,
        ipfs_hash: str,
        metadata: Dict
    ) -> Dict:
        """Store evidence on blockchain"""
        
        # Build transaction
        transaction = self.contract.functions.storeEvidence(
            ipfs_hash,
            file_hash,
            json.dumps(metadata)
        ).build_transaction({
            'from': self.account.address,
            'gas': 300000,
            'gasPrice': self.w3.eth.gas_price,
            'nonce': self.w3.eth.get_transaction_count(self.account.address),
        })
        
        # Sign transaction
        signed_txn = self.w3.eth.account.sign_transaction(
            transaction,
            self.private_key
        )
        
        # Send transaction
        tx_hash = self.w3.eth.send_raw_transaction(signed_txn.rawTransaction)
        
        # Wait for confirmation
        receipt = self.w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
        
        if receipt['status'] != 1:
            raise Exception("Transaction failed")
        
        # Parse logs to get token ID
        token_id = self._parse_token_id_from_logs(receipt)
        
        return {
            "transaction_hash": receipt['transactionHash'].hex(),
            "contract_address": self.contract_address,
            "token_id": token_id,
            "block_number": receipt['blockNumber'],
            "gas_used": receipt['gasUsed'],
            "network": "polygon_mumbai"
        }
    
    async def verify_evidence(self, token_id: int) -> Optional[Dict]:
        """Verify evidence from blockchain"""
        
        try:
            evidence = self.contract.functions.verifyEvidence(token_id).call()
            
            return {
                "verified": True,
                "token_id": evidence[0],
                "submitter": evidence[1],
                "ipfs_hash": evidence[2],
                "file_hash": evidence[3],
                "timestamp": evidence[4],
                "metadata": json.loads(evidence[5]),
                "is_verified": evidence[6]
            }
        except Exception as e:
            return {
                "verified": False,
                "error": str(e)
            }
    
    async def verify_by_file_hash(self, file_hash: str) -> Optional[Dict]:
        """Verify evidence by file hash"""
        
        try:
            token_id = self.contract.functions.verifyByFileHash(file_hash).call()
            
            if token_id == 0:
                return {"verified": False, "error": "Evidence not found"}
            
            return await self.verify_evidence(token_id)
        except Exception as e:
            return {
                "verified": False,
                "error": str(e)
            }
    
    def _parse_token_id_from_logs(self, receipt: Dict) -> int:
        """Parse token ID from transaction logs"""
        
        for log in receipt['logs']:
            if log['address'].lower() == self.contract_address.lower():
                # Parse EvidenceStored event
                try:
                    token_id = int(log['topics'][1].hex(), 16)
                    return token_id
                except:
                    continue
        
        # Fallback: call function to get latest token ID
        return self.contract.functions._tokenIdCounter().call()
    
    def get_network_info(self) -> Dict:
        """Get network information"""
        
        return {
            "network": "polygon_mumbai",
            "chain_id": self.w3.eth.chain_id,
            "block_number": self.w3.eth.block_number,
            "gas_price": self.w3.eth.gas_price,
            "contract_address": self.contract_address
        }
```

### Step 4: QR Code Generator

```python
# backend/services/qr_service.py
import qrcode
from io import BytesIO
from typing import Optional
import os
import boto3
from botocore.client import Config

class QRCodeService:
    def __init__(self, s3_client=None):
        self.s3_client = s3_client
        self.frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173")
    
    def generate_verification_qr(
        self,
        transaction_hash: str,
        token_id: Optional[int] = None
    ) -> str:
        """Generate QR code for blockchain verification"""
        
        # Create verification URL
        if token_id:
            verification_url = f"{self.frontend_url}/verify/token/{token_id}"
        else:
            verification_url = f"{self.frontend_url}/verify/tx/{transaction_hash}"
        
        # Generate QR code
        qr = qrcode.QRCode(
            version=1,
            error_correction=qrcode.constants.ERROR_CORRECT_L,
            box_size=10,
            border=4,
        )
        qr.add_data(verification_url)
        qr.make(fit=True)
        
        # Create image with custom styling
        img = qr.make_image(
            fill_color="#000000",
            back_color="#FFFFFF"
        )
        
        # Add logo in center (optional)
        # self._add_logo_to_qr(img)
        
        # Save to buffer
        buffer = BytesIO()
        img.save(buffer, format='PNG')
        buffer.seek(0)
        
        # Upload to S3
        filename = f"qr-codes/{transaction_hash}.png"
        url = self._upload_to_s3(buffer, filename)
        
        return {
            "qr_code_url": url,
            "verification_url": verification_url
        }
    
    def _upload_to_s3(self, buffer: BytesIO, key: str) -> str:
        """Upload QR code to S3"""
        
        if self.s3_client:
            self.s3_client.put_object(
                Bucket=os.getenv("S3_BUCKET", "deepguard-evidence"),
                Key=key,
                Body=buffer.getvalue(),
                ContentType="image/png",
                ACL="public-read"
            )
            return f"https://{os.getenv('S3_BUCKET')}.s3.amazonaws.com/{key}"
        else:
            # Fallback: save locally
            import os
            os.makedirs("temp/qr-codes", exist_ok=True)
            local_path = f"temp/qr-codes/{key.split('/')[-1]}"
            with open(local_path, "wb") as f:
                f.write(buffer.getvalue())
            return f"/{local_path}"
```

### Step 5: API Endpoints

```python
# backend/api/endpoints/blockchain.py
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional, Dict
import uuid

from backend.services.blockchain_service import BlockchainService
from backend.services.ipfs_service import IPFSService
from backend.services.qr_service import QRCodeService
from backend.core.auth import get_current_user
from backend.models.user import User
from backend.database import get_db
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/blockchain", tags=["blockchain"])

# Pydantic models
class StoreEvidenceRequest(BaseModel):
    case_id: str
    metadata: Optional[Dict] = None

# Initialize services
blockchain_service = BlockchainService()
ipfs_service = IPFSService()
qr_service = QRCodeService()

@router.post("/store-evidence")
async def store_evidence_blockchain(
    request: StoreEvidenceRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Store evidence on blockchain"""
    
    # Get case details
    from backend.crud import get_case_by_id, get_detection_result
    case = await get_case_by_id(db, request.case_id)
    if not case:
        raise HTTPException(404, "Case not found")
    
    detection_result = await get_detection_result(db, request.case_id)
    
    # Download file from S3
    file_content = await _download_file(case.file_url)
    
    # Prepare metadata
    metadata = request.metadata or {
        "case_id": request.case_id,
        "user_id": str(current_user.id),
        "verdict": detection_result.verdict,
        "confidence": detection_result.confidence,
        "timestamp": case.created_at.isoformat(),
        "file_name": case.metadata.get("file_name", "unknown"),
        "file_size": case.file_size,
        "media_type": case.media_type,
        "detection_scores": {
            "face_inconsistency": detection_result.face_inconsistency_score,
            "gan_fingerprint": detection_result.gan_fingerprint_score,
            "temporal_flickering": detection_result.temporal_flickering_score
        }
    }
    
    # Upload to IPFS
    ipfs_result = await ipfs_service.upload_evidence_package(file_content, metadata)
    
    # Store on blockchain
    blockchain_result = await blockchain_service.store_evidence(
        file_hash=case.file_hash,
        ipfs_hash=ipfs_result["file_ipfs_hash"],
        metadata=metadata
    )
    
    # Generate QR code
    qr_result = qr_service.generate_verification_qr(
        transaction_hash=blockchain_result["transaction_hash"],
        token_id=blockchain_result["token_id"]
    )
    
    # Save to database
    from backend.crud import save_blockchain_evidence
    await save_blockchain_evidence(
        db=db,
        case_id=request.case_id,
        transaction_hash=blockchain_result["transaction_hash"],
        network=blockchain_result["network"],
        contract_address=blockchain_result["contract_address"],
        token_id=blockchain_result["token_id"],
        ipfs_hash=ipfs_result["file_ipfs_hash"],
        metadata=metadata,
        qr_code_url=qr_result["qr_code_url"]
    )
    
    return {
        **blockchain_result,
        **ipfs_result,
        **qr_result,
        "message": "Evidence successfully stored on blockchain"
    }

@router.get("/verify/token/{token_id}")
async def verify_by_token_id(token_id: int):
    """Verify evidence by token ID"""
    
    result = await blockchain_service.verify_evidence(token_id)
    
    if not result["verified"]:
        raise HTTPException(404, result.get("error", "Evidence not found"))
    
    return result

@router.get("/verify/tx/{transaction_hash}")
async def verify_by_transaction(transaction_hash: str):
    """Verify evidence by transaction hash"""
    
    # Get token ID from transaction (simplified)
    # In production, query logs or database
    from backend.database import get_db
    db = get_db()
    from backend.crud import get_blockchain_evidence_by_tx
    evidence = await get_blockchain_evidence_by_tx(db, transaction_hash)
    
    if not evidence:
        raise HTTPException(404, "Evidence not found")
    
    result = await blockchain_service.verify_evidence(evidence.token_id)
    
    return result

@router.get("/verify/file/{file_hash}")
async def verify_by_file_hash(file_hash: str):
    """Verify evidence by file hash"""
    
    result = await blockchain_service.verify_by_file_hash(file_hash)
    
    if not result["verified"]:
        raise HTTPException(404, result.get("error", "Evidence not found"))
    
    return result

@router.get("/status/{case_id}")
async def get_blockchain_status(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Get blockchain status for a case"""
    
    from backend.crud import get_blockchain_evidence_by_case
    evidence = await get_blockchain_evidence_by_case(db, case_id)
    
    if not evidence:
        return {
            "is_stored": False,
            "message": "Evidence not yet stored on blockchain"
        }
    
    # Verify on blockchain
    verification = await blockchain_service.verify_evidence(evidence.token_id)
    
    return {
        "is_stored": True,
        "transaction_hash": evidence.transaction_hash,
        "token_id": evidence.token_id,
        "network": evidence.network,
        "contract_address": evidence.contract_address,
        "qr_code_url": evidence.qr_code_url,
        "verification": verification
    }

@router.get("/network-info")
async def get_network_info():
    """Get blockchain network information"""
    
    return blockchain_service.get_network_info()

async def _download_file(url: str) -> bytes:
    """Download file from URL"""
    import httpx
    async with httpx.AsyncClient() as client:
        response = await client.get(url)
        return response.content
```

### Step 6: Database Integration

```python
# backend/models/blockchain_evidence.py
from sqlalchemy import Column, String, Integer, DateTime, ForeignKey, JSON, Boolean
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime

class BlockchainEvidence(Base):
    __tablename__ = "blockchain_evidence"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id"), nullable=False)
    transaction_hash = Column(String(66), unique=True, nullable=False, index=True)
    network = Column(String(20), nullable=False)  # polygon_mumbai, polygon_mainnet
    contract_address = Column(String(42), nullable=False)
    token_id = Column(Integer, nullable=False)
    ipfs_hash = Column(String(64))
    metadata = Column(JSON)
    qr_code_url = Column(String(500))
    created_at = Column(DateTime, default=datetime.utcnow)
```

### Step 7: Frontend Integration

Add blockchain verification page to frontend:

```typescript
// frontend/src/app/pages/BlockchainVerify.tsx
import { useState, useEffect } from "react";
import { useParams } from "react-router";
import { CheckCircle, XCircle, Loader2, ExternalLink } from "lucide-react";

export function BlockchainVerify() {
  const { type, id } = useParams();
  const [loading, setLoading] = useState(true);
  const [evidence, setEvidence] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    verifyEvidence();
  }, [type, id]);

  const verifyEvidence = async () => {
    try {
      setLoading(true);
      const endpoint = type === "token" 
        ? `/api/v1/blockchain/verify/token/${id}`
        : `/api/v1/blockchain/verify/tx/${id}`;
      
      const response = await fetch(endpoint);
      const data = await response.json();
      
      if (data.verified) {
        setEvidence(data);
      } else {
        setError(data.error || "Verification failed");
      }
    } catch (err) {
      setError("Failed to verify evidence");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="animate-spin" size={48} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <XCircle size={64} className="text-red-500 mx-auto mb-4" />
          <p className="text-xl">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-8">
      <div className="max-w-2xl mx-auto">
        <CheckCircle size={64} className="text-green-500 mx-auto mb-4" />
        <h1 className="text-3xl font-bold text-center mb-8">
          Evidence Verified on Blockchain
        </h1>
        
        <div className="bg-white rounded-lg p-6 shadow-lg space-y-4">
          <div>
            <label className="font-semibold">Token ID:</label>
            <p>{evidence.token_id}</p>
          </div>
          
          <div>
            <label className="font-semibold">Submitter Address:</label>
            <p className="font-mono text-sm">{evidence.submitter}</p>
          </div>
          
          <div>
            <label className="font-semibold">IPFS Hash:</label>
            <a 
              href={`https://ipfs.io/ipfs/${evidence.ipfs_hash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-blue-500"
            >
              {evidence.ipfs_hash} <ExternalLink size={16} />
            </a>
          </div>
          
          <div>
            <label className="font-semibold">File Hash (SHA-256):</label>
            <p className="font-mono text-sm break-all">{evidence.file_hash}</p>
          </div>
          
          <div>
            <label className="font-semibold">Timestamp:</label>
            <p>{new Date(evidence.timestamp * 1000).toLocaleString()}</p>
          </div>
          
          <div>
            <label className="font-semibold">Verified:</label>
            <p>{evidence.is_verified ? "Yes" : "No"}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
```

---

## Testing

```python
# tests/test_blockchain.py
import pytest
from backend.services.blockchain_service import BlockchainService

def test_blockchain_connection():
    service = BlockchainService()
    assert service.w3.is_connected()

def test_contract_loaded():
    service = BlockchainService()
    assert service.contract.address is not None

@pytest.mark.asyncio
async def test_store_and_verify_evidence():
    service = BlockchainService()
    
    # Test with mock data
    result = await service.store_evidence(
        file_hash="test_hash_123",
        ipfs_hash="QmTest123",
        metadata={"test": "data"}
    )
    
    assert "transaction_hash" in result
    assert "token_id" in result
    
    # Verify
    verification = await service.verify_evidence(result["token_id"])
    assert verification["verified"] == True
```

---

## Deployment Checklist

### Smart Contract Deployment

- [ ] Compile contract with Hardhat
- [ ] Deploy to Polygon Mumbai testnet
- [ ] Verify contract on Polygonscan
- [ ] Save contract address and ABI
- [ ] Test contract functions
- [ ] Deploy to Polygon mainnet (when ready)

### Backend Configuration

- [ ] Set POLYGON_RPC_URL in .env
- [ ] Set BLOCKCHAIN_PRIVATE_KEY in .env
- [ ] Set CONTRACT_ADDRESS in .env
- [ ] Set IPFS_URL in .env
- [ ] Configure S3 for QR code storage
- [ ] Test blockchain service connection

### Frontend Integration

- [ ] Add blockchain verification route
- [ ] Create verification page component
- [ ] Add QR code display on evidence page
- [ ] Test verification flow

---

## Cost Considerations

### Polygon Mumbai (Testnet)
- **Transaction Cost**: FREE (testnet MATIC)
- **Gas**: ~0.01 MATIC per transaction (covered by faucet)

### Polygon Mainnet
- **Transaction Cost**: ~$0.01-0.10 per transaction
- **Gas**: Varies based on network congestion
- **Contract Deployment**: ~$0.50-2.00

### IPFS (Pinata)
- **Free Tier**: 1GB storage, 50GB bandwidth/month
- **Paid**: $5/month for 10GB

---

## Security Considerations

1. **Private Key Security**: Never commit private keys to Git
2. **Contract Access Control**: Use Ownable for admin functions
3. **Input Validation**: Validate all inputs before contract calls
4. **Reentrancy Protection**: Use checks-effects-interactions pattern
5. **Gas Optimization**: Optimize contract for lower gas costs

---

**Estimated Implementation Time**: 2 hours
**Dependencies**: web3, ipfshttpclient, qrcode, hardhat, openzeppelin
